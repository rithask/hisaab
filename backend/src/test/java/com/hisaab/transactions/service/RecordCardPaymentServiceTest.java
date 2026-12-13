package com.hisaab.transactions.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.common.exception.BadRequestException;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.transactions.dto.CardPaymentMatchResponse;
import com.hisaab.transactions.dto.CardPaymentRequest;
import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.repository.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class RecordCardPaymentServiceTest {
    private static final BigDecimal AMOUNT = new BigDecimal("750.25");
    private static final Instant PAID_AT = Instant.parse("2026-11-15T10:00:00Z");

    private final AccountRepository accounts = mock(AccountRepository.class);
    private final TransactionRepository entries = mock(TransactionRepository.class);
    private final TransactionService transactions = mock(TransactionService.class);
    private final TransferService transfers = mock(TransferService.class);
    private final RecordCardPaymentService payments = new RecordCardPaymentService(accounts, entries, transactions, transfers);
    private final Account bank = account(1L, AccountType.BANK);
    private final Account card = account(2L, AccountType.CREDIT_CARD);
    private final Transaction debit = entry(10L, bank, Direction.DEBIT);
    private final Transaction credit = entry(11L, card, Direction.CREDIT);

    private static Account account(long id, AccountType type) {
        Account account = new Account();
        account.setType(type);
        account.setId(id);
        account.setName("Example " + type);
        return account;
    }

    private static Transaction entry(long id, Account account, Direction direction) {
        Transaction entry = new Transaction();
        entry.setId(id);
        entry.setAccount(account);
        entry.setDirection(direction);
        entry.setAmount(AMOUNT);
        entry.setOccurredAt(PAID_AT);
        return entry;
    }

    @BeforeEach
    void lockAccounts() {
        when(accounts.findLockedById(bank.getId())).thenReturn(Optional.of(bank));
        when(accounts.findLockedById(card.getId())).thenReturn(Optional.of(card));
    }

    private void matches(Transaction... candidates) {
        when(entries.findCardPaymentMatches(bank.getId(), card.getId(), AMOUNT,
                PAID_AT.minus(TransferService.WINDOW), PAID_AT.plus(TransferService.WINDOW)))
                .thenReturn(List.of(candidates));
    }

    private CardPaymentRequest request(List<Long> reviewedIds, Long debitId, Long creditId) {
        return new CardPaymentRequest(bank.getId(), card.getId(), AMOUNT, PAID_AT, reviewedIds, debitId, creditId);
    }

    private NewTransactionRequest newDebit() {
        return new NewTransactionRequest(bank.getId(), Direction.DEBIT, AMOUNT, "INR", PAID_AT,
                card.getName(), null, null, null, null, true, null);
    }

    @Test
    void reviewsBothSidesButShowsAnExistingTransferOnlyOnce() {
        Transaction linkedDebit = entry(12L, bank, Direction.DEBIT);
        Transaction linkedCredit = entry(13L, card, Direction.CREDIT);
        linkedDebit.setLinkedTxn(linkedCredit);
        linkedCredit.setLinkedTxn(linkedDebit);
        Transaction unrelated = entry(14L, bank, Direction.DEBIT);
        unrelated.setLinkedTxn(entry(15L, account(3L, AccountType.BANK), Direction.CREDIT));
        matches(debit, credit, linkedDebit, linkedCredit, unrelated);

        assertThat(payments.review(request(null, null, null))).containsExactly(
                new CardPaymentMatchResponse(10L, Direction.DEBIT, PAID_AT, null, false),
                new CardPaymentMatchResponse(11L, Direction.CREDIT, PAID_AT, null, false),
                new CardPaymentMatchResponse(12L, Direction.DEBIT, PAID_AT, null, true));
        verifyNoInteractions(transactions, transfers);
    }

    @Test
    void linksBothImportedSidesWithoutCreatingEntries() {
        matches(debit, credit);
        payments.record(request(List.of(10L, 11L), 10L, 11L));
        verify(transfers).link(debit, credit);
        verifyNoMoreInteractions(transfers);
        verifyNoInteractions(transactions);
    }

    @Test
    void createsOnlyTheMissingCardCreditForAnExistingDebit() {
        matches(debit);
        payments.record(request(List.of(10L), 10L, null));
        verify(transfers).createCardCredit(debit, card);
        verifyNoInteractions(transactions);
    }

    @Test
    void createsOnlyTheMissingDebitForAnExistingCardCredit() {
        matches(credit);
        when(transactions.createManual(newDebit(), bank)).thenReturn(debit);
        payments.record(request(List.of(11L), null, 11L));
        verify(transactions).createManual(newDebit(), bank);
        verify(transfers).link(debit, credit);
        verifyNoMoreInteractions(transfers);
    }

    @Test
    void lostResponseAndRetryCannotPostTwiceButAnExplicitSecondPaymentIsAllowed() {
        matches();
        when(transactions.createManual(newDebit(), bank)).thenReturn(debit);
        CardPaymentRequest original = request(List.of(), null, null);
        payments.record(original);
        debit.setLinkedTxn(credit);
        credit.setLinkedTxn(debit);
        matches(debit, credit);

        assertThatThrownBy(() -> payments.record(original)).isInstanceOf(BadRequestException.class);
        verify(transactions).createManual(newDebit(), bank);
        verify(transfers).createCardCredit(debit, card);

        Transaction secondDebit = entry(12L, bank, Direction.DEBIT);
        when(transactions.createManual(newDebit(), bank)).thenReturn(secondDebit);
        payments.record(request(List.of(10L), null, null));
        verify(transfers).createCardCredit(secondDebit, card);
    }

    @Test
    void refusesMissingStaleWrongDirectionOrAlreadyLinkedSelections() {
        matches(debit);
        assertThatThrownBy(() -> payments.record(request(null, null, null))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> payments.record(request(List.of(10L, 11L), 10L, 11L))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> payments.record(request(List.of(10L), 99L, null))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> payments.record(request(List.of(10L), null, 10L))).isInstanceOf(BadRequestException.class);
        debit.setLinkedTxn(credit);
        assertThatThrownBy(() -> payments.record(request(List.of(10L), 10L, null))).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(transactions, transfers);
    }

    @Test
    void rejectsNonPositiveOrSubPaiseAmountsBeforeQueryingTheLedger() {
        for (String amount : List.of("0", "-10", "1.001")) {
            CardPaymentRequest invalid = new CardPaymentRequest(1L, 2L, new BigDecimal(amount), PAID_AT, List.of(), null, null);
            assertThatThrownBy(() -> payments.review(invalid)).isInstanceOf(BadRequestException.class);
            assertThatThrownBy(() -> payments.record(invalid)).isInstanceOf(BadRequestException.class);
        }
        verifyNoInteractions(entries, transactions, transfers);
    }

    @Test
    void refusesArchivedAccountsAndNonCardDestinations() {
        CardPaymentRequest payment = request(List.of(), null, null);
        bank.setArchived(true);
        assertThatThrownBy(() -> payments.record(payment)).isInstanceOf(BadRequestException.class);
        bank.setArchived(false);
        card.setType(AccountType.BANK);
        assertThatThrownBy(() -> payments.record(payment)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(entries, transactions, transfers);
    }
}
