package com.hisaab.messages.reading;

import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.model.CardStatement;
import com.hisaab.accounts.model.StatementTerms;
import com.hisaab.accounts.repository.CardStatementRepository;
import java.util.Optional;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Institution;
import com.hisaab.messages.model.*;
import com.hisaab.messages.repository.TrustedSenderRepository;
import com.hisaab.messages.service.SenderTrust;
import com.hisaab.messages.service.SmsSenders;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class ReadCardBillTest {
    private static final Instant RECEIVED = Instant.parse("2026-12-01T19:30:00Z"); // 2 Dec in India
    private static final String BILL = "HDFC Credit Card ending in 4321. Total Amount Due: INR 12,345.67. Due date: 22-Dec-2026.";
    private final AccountRepository accounts = mock(AccountRepository.class);
    private final CardStatementRepository statements = mock(CardStatementRepository.class);
    private CardStatement notice;
    private final ReadCardBill step = new ReadCardBill(accounts,
            new SenderTrust(mock(TrustedSenderRepository.class)), mock(SmsSenders.class), statements);
    private final Account card = new Account();

    ReadCardBillTest() {
        card.setId(1L);
        when(statements.findFirstByAccountIdAndConfirmedOrderByCycleDesc(1L, false))
                .thenAnswer(call -> Optional.ofNullable(notice));
        when(statements.save(any())).thenAnswer(call -> notice = call.getArgument(0));
        card.setType(AccountType.CREDIT_CARD);
        card.setInstitution(Institution.HDFC);
        card.setStatementDay(2);
        when(accounts.findLockedByLast4AndArchivedFalse("4321")).thenReturn(List.of(card));
    }

    private MessageReading read(String text, String from, String check) {
        var raw = new InboxMessage();
        raw.setChannel(from == null ? Channel.SMS : Channel.EMAIL);
        raw.setFromAddress(from);
        raw.setSenderCheck(check);
        raw.setBodyText(text);
        raw.setReceivedAt(RECEIVED);
        var reading = new MessageReading(raw, from == null ? null : new EmailContent(from, "Credit card bill", RECEIVED, text));
        step.apply(reading);
        assertThat(reading.txn()).isNull();
        assertThat(reading.parsed()).isNull();
        return reading;
    }

    @Test
    void reminderFootersDoNotTurnABillIntoAPayment() {
        var result = read(BILL.replace("Due date:", "Pay on or before")
                + " Ignore if already paid. Your account will be auto-debited.", null, null);
        assertThat(result.raw.getStatus()).isEqualTo(EmailStatus.STATEMENT);
        assertThat(notice.getTerms().amount()).isEqualByComparingTo("12345.67");
    }

    @Test
    void duplicateEmailAddsOnlyTheMissingMinimum() {
        var first = read(BILL, null, null);
        assertThat(first.done()).isTrue();
        assertThat(first.raw.getStatus()).isEqualTo(EmailStatus.STATEMENT);
        assertThat(notice.getTerms().statementDate()).isEqualTo("2026-12-02");
        var second = read(BILL + " Minimum Amount Due: ₹500", "alerts@hdfcbank.com", SenderTrust.PASS);
        assertThat(second.done()).isTrue();
        assertThat(notice.getTerms().minimumDue()).isEqualByComparingTo("500");
        assertThat(notice.getTerms().amount()).isEqualByComparingTo("12345.67");
    }

    @Test
    void twoDifferentAmountsForOneCycleNeedReviewAndOlderBillsNeverReplaceNewerOnes() {
        read(BILL, null, null);
        var original = notice.getTerms();
        assertThat(read(BILL.replace("12,345.67", "999"), null, null).raw.getStatus()).isEqualTo(EmailStatus.NEEDS_REVIEW);
        read(BILL.replace("Dec", "Nov"), null, null);
        assertThat(notice.getTerms()).isSameAs(original);
    }

    @Test
    void ownerConfirmationWins() {
        var confirmed = new CardStatement(1L, true);
        confirmed.record(new StatementTerms(LocalDate.of(2026, 12, 1), null, BigDecimal.TEN, null), null);
        when(statements.findFirstByAccountIdAndConfirmedOrderByCycleDesc(1L, true)).thenReturn(Optional.of(confirmed));
        read(BILL, null, null);
        assertThat(notice).isNull();
        assertThat(confirmed.getTerms().amount()).isEqualByComparingTo("10");
    }

    @Test
    void neverGuessesCardOrCycle() {
        card.setStatementDay(null);
        assertThat(read(BILL, null, null).raw.getStatus()).isEqualTo(EmailStatus.NEEDS_REVIEW);
        card.setStatementDay(2);
        when(accounts.findLockedByLast4AndArchivedFalse("4321")).thenReturn(List.of(card, card));
        assertThat(read(BILL, null, null).raw.getStatus()).isEqualTo(EmailStatus.NEEDS_REVIEW);
        when(accounts.findLockedByLast4AndArchivedFalse("4321")).thenReturn(List.of());
        assertThat(read(BILL, null, null).raw.getStatus()).isEqualTo(EmailStatus.NEEDS_REVIEW);
        assertThat(notice).isNull();
    }

    @Test
    void respectsSenderChecks() {
        assertThat(read(BILL, "test@hdfcbank.com", SenderTrust.FAIL).raw.getHold()).isEqualTo(SenderTrust.UNVERIFIED_SENDER);
        assertThat(read(BILL, "test@example.invalid", SenderTrust.NONE).raw.getHold()).isEqualTo(SenderTrust.UNKNOWN_SENDER);
        assertThat(read(BILL, "alerts@axisbank.com", SenderTrust.PASS).raw.getStatus()).isEqualTo(EmailStatus.NEEDS_REVIEW);
        assertThat(notice).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "SBI Card XX4321 statement date 02/12/26. TAD Rs. 1,23,456.78 MAD Rs.500 pay by 22/12/26",
            "Axis Bank Credit Card ****4321 bill generated on 2 December 2026. Bill Amount ₹123456.78. Minimum due INR 500 due on 22 Dec 2026",
            "ICICI CC 4321 Statement dated 2026-12-02. Total amount due (TAD): 123,456.78, Minimum Amount Due (MAD): 500. Payment due date 2026-12-22",
            "Canara Bank Card No. 4321 statement date: 02.12.2026 Total due amount Rs.1,23,456.78 Min. Amt. Due: 500 due by 22.12.2026"
    })
    void explicitDatesDoNotNeedCycleSettings(String message) {
        card.setInstitution(com.hisaab.messages.parser.SmsParser.institution(null, message));
        card.setStatementDay(null);
        assertThat(read(message, null, null).raw.getStatus()).isEqualTo(EmailStatus.STATEMENT);
        assertThat(notice.getTerms().statementDate()).isEqualTo("2026-12-02");
        assertThat(notice.getTerms().dueDate()).isEqualTo("2026-12-22");
        assertThat(notice.getTerms().amount()).isEqualByComparingTo("123456.78");
        assertThat(notice.getTerms().minimumDue()).isEqualByComparingTo("500");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "Total due -400", "Total due 500 CR", "Remaining statement balance INR 30", "Remaining total amount due INR 1200",
            "Minimum due ₹500", "Remaining due ₹500", "Total due 1,23", "Total due 1.001",
            "Total due 100 and total due 200", "Total due 100 Minimum due 101",
            "Total due 100 Statement date 31 Nov 2026", "Total due 100 Statement date 3 Dec 2026",
            "Total due 100 Card X5555", "Total due 100 pay by 21 Dec 2026"
    })
    void incompleteOrContradictoryBillsStopForReview(String fields) {
        var result = read("HDFC card X4321 bill " + fields + " Due date 22 Dec 2026", null, null);
        assertThat(result.done()).isTrue();
        assertThat(result.raw.getStatus()).isEqualTo(EmailStatus.NEEDS_REVIEW);
        assertThat(notice).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "Payment of INR 500 received towards your card bill",
            "HDFC credit card X4321 credited INR 500 for bill payment",
            "OTP for credit card bill payment", "INR 400 spent on HDFC card at Bill Store",
            "Your debit card bill payment is due"
    })
    void receiptsAndOtherMessagesContinueToTheNormalReader(String text) {
        assertThat(read(text, null, null).done()).isFalse();
        assertThat(notice).isNull();
    }
}
