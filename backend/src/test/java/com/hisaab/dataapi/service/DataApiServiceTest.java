package com.hisaab.dataapi.service;

import com.hisaab.common.model.Direction;
import com.hisaab.common.util.Money;
import com.hisaab.accounts.model.Account;
import com.hisaab.categories.model.Category;
import com.hisaab.dataapi.model.ApiToken;
import com.hisaab.people.model.Person;
import com.hisaab.transactions.model.Transaction;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DataApiServiceTest {
    private static Transaction txn(Direction direction, Long categoryId, long accountId, boolean transfer) {
        Transaction transaction = new Transaction();
        transaction.setDirection(direction);
        transaction.setTransfer(transfer);
        Account account = new Account();
        account.setId(accountId);
        transaction.setAccount(account);
        if (categoryId != null) {
            Category category = new Category();
            category.setId(categoryId);
            transaction.setCategory(category);
        }
        return transaction;
    }

    @Test
    void aTokenSeesOnlyWhatItsLimitsAllow() {
        ApiToken fuel = new ApiToken();
        fuel.limitCategories(java.util.Set.of("5"));
        assertThat(DataApiService.visible(fuel, txn(Direction.DEBIT, 5L, 1, false))).isTrue();
        assertThat(DataApiService.visible(fuel, txn(Direction.DEBIT, 1L, 1, false))).isFalse();
        assertThat(DataApiService.visible(fuel, txn(Direction.DEBIT, null, 1, false))).isFalse();
        // money coming in only when allowed; transfers between my own accounts never
        assertThat(DataApiService.visible(fuel, txn(Direction.CREDIT, 5L, 1, false))).isFalse();
        ApiToken all = new ApiToken();
        all.setMoneyIn(true);
        assertThat(DataApiService.visible(all, txn(Direction.CREDIT, 16L, 1, false))).isTrue();
        assertThat(DataApiService.visible(all, txn(Direction.DEBIT, null, 1, true))).isFalse();
        all.limitAccounts(java.util.Set.of(2L));
        assertThat(DataApiService.visible(all, txn(Direction.DEBIT, 5L, 1, false))).isFalse();
    }

    @Test
    void whatAFriendPaidForMeIsNotInTheApi() {
        Transaction transaction = txn(Direction.DEBIT, 5L, 1, false);
        transaction.setAccount(null);
        transaction.setPaidBy(new Person());
        assertThat(DataApiService.visible(new ApiToken(), transaction)).isFalse();
    }

    @Test
    void cursorsRoundTripAndBadOnesAreRefused() {
        var c = new DataApiService.Cursor(false, Instant.parse("2026-11-12T08:14:00Z"), 812);
        assertThat(DataApiService.Cursor.decode(c.encode())).isEqualTo(c);
        // an updated_since list keeps the database's microseconds, so no change is skipped between pages
        var u = new DataApiService.Cursor(true, Instant.parse("2026-11-12T08:14:00.123456Z"), 812);
        assertThat(DataApiService.Cursor.decode(u.encode())).isEqualTo(u);
        assertThatThrownBy(() -> DataApiService.Cursor.decode("zzz")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void moneyIsADecimalStringWithItsCurrencyAndTimesCarryTheirOffset() {
        assertThat(DataApiService.amount(new BigDecimal("2500")).value()).isEqualTo("2500.00");
        assertThat(DataApiService.amount(new BigDecimal("0.1")).value()).isEqualTo("0.10");
        assertThat(DataApiService.amount(new BigDecimal("2500")).currency()).isEqualTo("INR");
        Instant instant = Instant.parse("2026-11-12T08:14:00Z");
        String timestamp = DataApiService.time(instant);
        assertThat(timestamp).matches("2026-11-12T[0-9]{2}:[0-9]{2}:00(Z|[+-][0-9]{2}:[0-9]{2})");
        assertThat(OffsetDateTime.parse(timestamp)).isEqualTo(instant.atZone(Money.ZONE).toOffsetDateTime());
    }
}
