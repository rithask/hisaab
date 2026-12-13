package com.hisaab.transactions.service;

import com.hisaab.transactions.dto.ActivityFilter;
import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AccountRepository;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.common.model.Institution;
import com.hisaab.common.util.Money;
import com.hisaab.transactions.dto.NewTransactionRequest;
import com.hisaab.transactions.service.TransactionFacade;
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

@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class ActivityIT {
    @Autowired AccountRepository accounts;
    @Autowired TransactionFacade transactions;

    @Test
    void totalsCoverAllPagesButExcludeTransfersAndOtherMerchants() {
        var account = new Account();
        account.setName("Example");
        account.setType(AccountType.CREDIT_CARD);
        account.setInstitution(Institution.HDFC);
        account.setOpeningDate(Instant.EPOCH);
        account.setOpeningBalance(BigDecimal.ZERO);
        accounts.save(account);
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
    }
}
