package com.hisaab.messages;

import com.hisaab.accounts.dto.BalanceRequest;
import com.hisaab.accounts.dto.CardInfoResponse;
import com.hisaab.accounts.dto.CardStatementRequest;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.accounts.service.AccountService;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.common.model.Institution;
import com.hisaab.common.util.Money;
import com.hisaab.messages.model.EmailStatus;
import com.hisaab.messages.model.IncomingEmail;
import com.hisaab.messages.service.MessageProcessor;
import com.hisaab.messages.service.SenderTrust;
import com.hisaab.statements.model.ImportStatus;
import com.hisaab.statements.model.StatementImport;
import com.hisaab.statements.repository.StatementImportRepository;
import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.repository.TransactionRepository;
import com.hisaab.transactions.service.TransactionFacade;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Run with -Dtest=CardBillIT and HISAAB_TEST_DB_URL pointing at disposable PostgreSQL. Flyway runs at startup. */
@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class CardBillIT {
    @Autowired MessageProcessor messages;
    @Autowired AccountRepository accounts;
    @Autowired AccountService balances;
    @Autowired TransactionFacade transactions;
    @Autowired TransactionRepository ledger;
    @Autowired StatementImportRepository imports;
    @Autowired EntityManager em;

    private final LocalDate date = LocalDate.now(Money.INDIA).minusDays(3);
    private final LocalDate due = date.plusDays(20);
    private final String text = "Credit card XX8071 statement date " + date
            + " Total amount due Rs.10,000 Minimum due Rs.500 Due date " + due;
    private Long card;
    private long before;

    @BeforeEach
    void setup() {
        card = account(AccountType.CREDIT_CARD, "8071", "10000").getId();
        before = ledger.count();
    }

    private Account account(AccountType type, String digits, String opening) {
        var a = new Account();
        a.setName("Example " + type);
        a.setType(type);
        a.setInstitution(Institution.HDFC);
        a.setLast4(digits);
        a.setOpeningDate(date.minusMonths(1).atStartOfDay(Money.INDIA).toInstant());
        a.setOpeningBalance(new BigDecimal(opening));
        return accounts.save(a);
    }

    private CardInfoResponse details() {
        em.flush();
        em.clear();
        return balances.view(balances.get(card)).card();
    }

    private void pay(String amount) {
        var bank = account(AccountType.BANK, "9012", "30000");
        transactions.create(new NewTransactionRequest(bank.getId(), Direction.DEBIT, new BigDecimal(amount), "INR",
                Instant.now(), "Test payment", null, null, null, null, true, card));
    }

    private void imported(String amount) {
        var statement = new StatementImport();
        statement.setAccount(balances.get(card));
        statement.setParser("test");
        statement.setLabel("Example statement");
        statement.setInstitution(Institution.HDFC);
        statement.setAccountType(AccountType.CREDIT_CARD);
        statement.setStatus(ImportStatus.IMPORTED);
        statement.setPeriodTo(date);
        statement.setClosingBalance(new BigDecimal(amount));
        imports.saveAndFlush(statement);
    }

    @Test
    void historyKeepsOlderCyclesAndCorrectsOneWithoutCreatingPayments() {
        imported("9500");
        messages.processSms("VM-HDFCBK", text, Instant.now());
        balances.statement(card, new CardStatementRequest(date, due, new BigDecimal("9100"), null));
        balances.statement(card, new CardStatementRequest(date.minusMonths(1), due.minusMonths(1), BigDecimal.TEN, null));
        em.flush();
        em.clear();
        balances.statement(card, new CardStatementRequest(date, due, new BigDecimal("9000"), null));
        assertThat(details().remainingDue()).isEqualByComparingTo("9000");
        var history = balances.history(card);
        assertThat(history).hasSize(2);
        assertThat(history.getFirst().total()).isEqualByComparingTo("9000");
        assertThat(history.getLast().total()).isEqualByComparingTo("10");
        assertThat(ledger.count()).isEqualTo(before);
    }

    @Test
    void paymentThenSmsEmailReplayAndPdfCountOnePayment() {
        pay("4000");
        var sms = messages.processSms("VM-HDFCBK", text, Instant.now());
        assertThat(sms.message().getStatus()).isEqualTo(EmailStatus.STATEMENT);
        assertThat(sms.txn()).isNull();
        assertThat(details().remainingDue()).isEqualByComparingTo("6000");
        assertThat(messages.processSms("VM-HDFCBK", text, Instant.now()).alreadySeen()).isTrue();
        var email = new IncomingEmail("example-alert", "alerts@hdfcbank.com", "Card bill", Instant.now(),
                text, List.of(), SenderTrust.PASS);
        assertThat(messages.process(email)).isTrue();
        assertThat(messages.process(email)).isFalse();
        assertThat(details().statementSource()).isEqualTo("Notified");
        // The bank later acknowledges the same payment that generated the card-side credit.
        var receipt = messages.processSms("VM-HDFCBK", "Rs.4000 credited to HDFC Credit Card XX8071 for bill payment", Instant.now());
        assertThat(receipt.message().getStatus()).isEqualTo(EmailStatus.DUPLICATE);
        imported("10000");
        var bill = details();
        assertThat(bill.statementSource()).isEqualTo("Imported");
        assertThat(bill.minimumDue()).isEqualByComparingTo("500");
        assertThat(bill.dueDate()).isEqualTo(due);
        assertThat(bill.remainingDue()).isEqualByComparingTo("6000");
        assertThat(bill.outstanding()).isEqualByComparingTo("6000");
        assertThat(ledger.count()).isEqualTo(before + 2);
    }

    @Test
    void emailThenAdjustmentPurchaseAndFullPayment() {
        messages.process(new IncomingEmail("example-bill", "alerts@hdfcbank.com", "Card statement",
                Instant.now(), text, List.of(), SenderTrust.PASS));
        assertThat(details().statementSource()).isEqualTo("Notified");
        balances.correct(card, new BalanceRequest(new BigDecimal("10000"), new BigDecimal("9900"), null, null));
        transactions.create(new NewTransactionRequest(card, Direction.DEBIT, new BigDecimal("3000"), "INR",
                Instant.now(), "Test store", null, null, null, null, false, null));
        assertThat(details().remainingDue()).isEqualByComparingTo("10000");
        pay("10000");
        var bill = details();
        assertThat(bill.remainingDue()).isZero();
        assertThat(bill.spentThisCycle()).isEqualByComparingTo("3000");
        assertThat(bill.outstanding()).isEqualByComparingTo("2900");
        assertThat(ledger.count()).isEqualTo(before + 4);
    }

    @Test
    void importedTotalWinsOverDifferentNoticeAndManualConfirmationWinsOverBoth() {
        imported("9500");
        messages.processSms("VM-HDFCBK", text, Instant.now());
        assertThat(details().remainingDue()).isEqualByComparingTo("9500");
        assertThat(details().minimumDue()).isNull();
        balances.statement(card, new CardStatementRequest(date, due, new BigDecimal("9100"), null));
        messages.processSms("VM-HDFCBK", "Reminder: " + text, Instant.now());
        assertThat(details().remainingDue()).isEqualByComparingTo("9100");
        assertThat(ledger.count()).isEqualTo(before);
    }
}
