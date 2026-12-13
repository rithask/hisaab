package com.hisaab.transactions.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.common.exception.BadRequestException;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.settings.service.SettingsService;
import com.hisaab.transactions.model.Transaction;
import com.hisaab.transactions.model.TransactionSource;
import com.hisaab.transactions.repository.TransactionRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Making the side of a transfer nobody reported, and undoing it. Made-up accounts and amounts. */
class TransferServiceTest {
    private final TransactionRepository txns = mock(TransactionRepository.class);
    private final TransferService transfers = new TransferService(txns, mock(SettingsService.class), mock(com.hisaab.people.service.SplitService.class));

    private static Account account(long id, String name, AccountType type) {
        Account a = new Account();
        a.setId(id);
        a.setName(name);
        a.setType(type);
        return a;
    }

    private final Account bank = account(1, "Savings", AccountType.BANK);
    private final Account card = account(2, "Travel card", AccountType.CREDIT_CARD);

    private Transaction billPayment() {
        Transaction t = new Transaction();
        t.setId(10L);
        t.setAccount(bank);
        t.setDirection(Direction.DEBIT);
        t.setAmount(new BigDecimal("12400.00"));
        t.setOccurredAt(Instant.parse("2026-11-20T10:00:00Z"));
        t.setSource(TransactionSource.EMAIL);
        return t;
    }

    @Test
    void independentlyRecordedAmountsMustAgreeBeforeLinking() {
        var debit = billPayment();
        var credit = billPayment();
        credit.setAccount(card);
        credit.setDirection(Direction.CREDIT);
        credit.setAmount(new BigDecimal("12400.01"));
        assertThatThrownBy(() -> transfers.link(debit, credit)).isInstanceOf(BadRequestException.class);
        assertThat(debit.getLinkedTxn()).isNull();
        assertThat(credit.getLinkedTxn()).isNull();
    }

    @Test
    void makesTheCardsSideWhenNobodyReportedIt() {
        when(txns.findTransferCandidates(any(), any(), any(), any(), any())).thenReturn(List.of());
        when(txns.save(any())).thenAnswer(i -> i.getArgument(0));
        Transaction payment = billPayment();

        Transaction side = transfers.transferTo(payment, card);

        assertThat(side.getAccount()).isSameAs(card);
        assertThat(side.getDirection()).isEqualTo(Direction.CREDIT);
        assertThat(side.getAmount()).isEqualByComparingTo("12400.00");
        assertThat(side.getOccurredAt()).isEqualTo(payment.getOccurredAt());
        assertThat(side.getSource()).isEqualTo(TransactionSource.TRANSFER);
        assertThat(side.getCounterparty()).isEqualTo("Savings");
        assertThat(payment.getLinkedTxn()).isSameAs(side);
        assertThat(side.getLinkedTxn()).isSameAs(payment);
        assertThat(payment.isTransfer()).isTrue();
        assertThat(side.isTransfer()).isTrue();
    }

    @Test
    void linksTheCardsSideWhenItsAlertCameAfterAll() {
        Transaction reported = new Transaction();
        reported.setId(11L);
        reported.setAccount(card);
        reported.setDirection(Direction.CREDIT);
        reported.setAmount(new BigDecimal("12400.00"));
        reported.setOccurredAt(Instant.parse("2026-11-20T11:00:00Z"));
        when(txns.findTransferCandidates(any(), any(), any(), any(), any())).thenReturn(List.of(reported));
        Transaction payment = billPayment();

        assertThat(transfers.transferTo(payment, card)).isSameAs(reported);
        verify(txns, never()).save(any());
        assertThat(payment.getLinkedTxn()).isSameAs(reported);
    }

    @Test
    void refusesTheSameAccountOrSomeoneElsesPayment() {
        assertThatThrownBy(() -> transfers.transferTo(billPayment(), bank)).isInstanceOf(BadRequestException.class);
        Transaction theirs = billPayment();
        theirs.setPaidBy(new com.hisaab.people.model.Person());
        assertThatThrownBy(() -> transfers.transferTo(theirs, card)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void undoingItRemovesTheSideTheAppMade() {
        when(txns.findTransferCandidates(any(), any(), any(), any(), any())).thenReturn(List.of());
        when(txns.save(any())).thenAnswer(i -> i.getArgument(0));
        Transaction payment = billPayment();
        Transaction side = transfers.transferTo(payment, card);

        transfers.unlink(payment);

        verify(txns).delete(side);
        assertThat(payment.getLinkedTxn()).isNull();
        assertThat(payment.isTransfer()).isFalse();
    }

    @Test
    void undoingKeepsASideThatWasReported() {
        Transaction a = billPayment(), b = billPayment();
        b.setId(12L);
        b.setAccount(card);
        b.setDirection(Direction.CREDIT);
        transfers.link(a, b);

        transfers.unlink(a);

        verify(txns, never()).delete(any(Transaction.class));
        assertThat(b.getLinkedTxn()).isNull();
    }

    @Test
    void lateBankAlertRequiresOneMatchingCardPayment() {
        Transaction payment = billPayment();
        payment.setSource(TransactionSource.MANUAL);
        assertThat(TransactionService.matchingCardDebit(List.of(payment), "Credit card payment")).isEmpty();
        Transaction credit = new Transaction();
        credit.setAccount(card);
        credit.setDirection(Direction.CREDIT);
        credit.setAmount(payment.getAmount());
        transfers.link(payment, credit);

        assertThat(TransactionService.matchingCardDebit(List.of(payment), "Credit card payment")).contains(payment);
        assertThat(TransactionService.matchingCardDebit(List.of(payment), card.getName())).contains(payment);
        assertThat(TransactionService.matchingCardDebit(List.of(payment), "Corner shop")).isEmpty();

        Transaction second = billPayment();
        second.setTransfer(true);
        second.setLinkedTxn(credit);
        assertThat(TransactionService.matchingCardDebit(List.of(payment, second), "Card payment")).isEmpty();
    }
}
