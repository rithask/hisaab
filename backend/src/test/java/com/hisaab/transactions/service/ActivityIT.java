package com.hisaab.transactions.service;

import com.hisaab.transactions.dto.ActivityFilter;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.common.model.Institution;
import com.hisaab.common.util.Money;
import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.dto.SplitRequest;
import com.hisaab.people.dto.SettlementRequest;
import com.hisaab.people.dto.SplitParticipantRequest;
import com.hisaab.people.model.Person;
import com.hisaab.people.model.SettlementDirection;
import com.hisaab.people.model.SplitMethod;
import com.hisaab.people.repository.PersonRepository;
import com.hisaab.people.service.PeopleService;
import com.hisaab.reports.service.ReportService;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class ActivityIT {
    @Autowired com.hisaab.accounts.service.AccountService accountService;
    @Autowired AccountRepository accounts;
    @Autowired TransactionFacade transactions;

    @Autowired PersonRepository people;
    @Autowired PeopleService repayments;
    @Autowired ReportService reports;
    @Autowired com.hisaab.reports.service.NetWorthService netWorth;

    private Account card() {
        var account = new Account();
        account.setName("Example");
        account.setType(AccountType.CREDIT_CARD);
        account.setInstitution(Institution.HDFC);
        account.setOpeningDate(Instant.EPOCH);
        account.setOpeningBalance(BigDecimal.ZERO);
        return accounts.save(account);
    }

    @Test
    void archiveKeepsSettledHistoryAndProtectsBothParticipants() {
        var account = card();
        var person = new Person();
        person.setName("Test participant");
        people.save(person);
        var debit = transactions.create(new NewTransactionRequest(account.getId(), Direction.DEBIT, BigDecimal.TEN,
                "INR", Instant.now(), "Meal", null, null, null, null, false, null));
        transactions.setSplit(debit.id(), new SplitRequest(SplitMethod.EQUAL, true,
                List.of(new SplitParticipantRequest(person.getId(), null))));
        repayments.record(new SettlementRequest(person.getId(), SettlementDirection.IN, new BigDecimal("5"),
                null, null, null, new BigDecimal("5")));
        repayments.archive(person.getId(), true);
        assertThat(repayments.detail(person.getId()).person().archived()).isTrue();
        repayments.archive(person.getId(), false);
        assertThat(repayments.detail(person.getId()).shares()).hasSize(1);
        assertThatThrownBy(() -> repayments.delete(person.getId())).hasMessageContaining("Archive");
        assertThatThrownBy(() -> accountService.delete(account.getId())).hasMessageContaining("Archive");
    }

    @Test
    void partialRepaymentsAndSplitsReconcileWithInsightsAcrossLocalMidnight() {
        var account = card();
        var person = new Person();
        person.setName("Example friend");
        people.save(person);
        var midnight = LocalDate.of(2026, 1, 1).atStartOfDay(Money.ZONE).toInstant();
        var debit = transactions.create(new NewTransactionRequest(account.getId(), Direction.DEBIT, new BigDecimal("100.01"),
                "INR", midnight.minusSeconds(1), "Example meal", null, null, null, null, false, null));
        transactions.setSplit(debit.id(), new SplitRequest(SplitMethod.EQUAL, true,
                List.of(new SplitParticipantRequest(person.getId(), null))));
        var credit = transactions.create(new NewTransactionRequest(account.getId(), Direction.CREDIT, new BigDecimal("60"),
                "INR", midnight, "Example credit", null, null, null, null, false, null));
        repayments.record(new SettlementRequest(person.getId(), SettlementDirection.IN, new BigDecimal("50"),
                null, credit.id(), null, new BigDecimal("50")));
        var filter = new ActivityFilter(account.getId(), null, null, null, "example", midnight.minusSeconds(1),
                midnight.plusSeconds(1), false, null, null, null, null, true);
        var page = transactions.list(filter, "newest", 0, 1, true);
        var report = reports.report(filter.from(), filter.to());
        var annual = reports.report(midnight.minusSeconds(86400L * 182), midnight.plusSeconds(86400L * 183));
        assertThat(annual.expense()).isEqualByComparingTo(report.expense());
        assertThat(annual.income()).isEqualByComparingTo(report.income());
        assertThat(annual.daily()).isEqualTo(report.daily());
        var comparison = reports.totals(filter.from(), filter.to());
        assertThat(comparison.expense()).isEqualByComparingTo(report.expense());
        assertThat(comparison.income()).isEqualByComparingTo(report.income());
        var start = LocalDate.of(2026, 1, 1);
        var history = netWorth.series(start.minusDays(10));
        assertThat(netWorth.series(start)).containsExactlyElementsOf(history.stream().filter(p -> !p.day().isBefore(start)).toList());
        assertThat(page.total()).isEqualTo(2);
        assertThat(page.expense()).isEqualByComparingTo("50.01").isEqualByComparingTo(report.expense());
        assertThat(page.income()).isEqualByComparingTo("10.00").isEqualByComparingTo(report.income());
        assertThat(page.dailyExpense()).containsOnlyKeys(LocalDate.of(2025, 12, 31));
    }

    @Test
    void totalsCoverAllPagesButExcludeTransfersAndOtherMerchants() {
        var account = card();
        var when = Instant.parse("2025-04-01T12:00:00Z");
        for (String merchant : List.of("Example", "Example", "Example market", "Move")) {
            transactions.create(new NewTransactionRequest(account.getId(), Direction.DEBIT, new BigDecimal("12.34"),
                    "INR", when, merchant, null, null, null, null, merchant.equals("Move"), null));
        }
        var filter = new ActivityFilter(account.getId(), null, null, null, null, null, null,
                true, null, null, null, null, false);
        var first = transactions.list(filter, "newest", 0, 1, true);
        assertThat(first.total()).isEqualTo(4);
        assertThat(first.expense()).isEqualByComparingTo("37.02");
        assertThat(first.dailyExpense()).containsEntry(when.atZone(Money.ZONE).toLocalDate(), first.expense());
        assertThat(first.income()).isZero();
        var exact = new ActivityFilter(account.getId(), null, null, null, null, when, when.plusSeconds(1),
                false, Direction.DEBIT, null, null, "Example", true);
        var second = transactions.list(exact, "largest", 1, 1, true);
        assertThat(second.expense()).isEqualByComparingTo("24.68");
        assertThat(second.total()).isEqualTo(2);
        for (String sort : List.of("newest", "oldest", "largest", "smallest")) {
            var all = transactions.list(exact, sort, 0, 10, false);
            var next = transactions.slice(exact, sort, 1, 1);
            assertThat(transactions.slice(exact, sort, 0, 1).hasMore()).isTrue();
            assertThat(next.items()).containsExactly(all.items().get(1));
            assertThat(next.hasMore()).isFalse();
        }
    }
}
