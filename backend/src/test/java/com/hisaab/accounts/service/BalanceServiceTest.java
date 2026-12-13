package com.hisaab.accounts.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.accounts.repository.AlertRepository;
import com.hisaab.common.exception.BadRequestException;
import com.hisaab.common.model.AccountType;
import com.hisaab.common.model.Direction;
import com.hisaab.transactions.model.TransactionSource;
import com.hisaab.transactions.repository.TransactionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class BalanceServiceTest {
    private final TransactionRepository txns = mock(TransactionRepository.class);
    private final BalanceService balances = new BalanceService(txns, mock(AlertRepository.class));
    private final Instant start = Instant.parse("2025-01-01T00:00:00Z");

    @ParameterizedTest
    @CsvSource({"BANK,250,CREDIT", "CASH,-200,DEBIT", "CREDIT_CARD,1000,DEBIT", "CREDIT_CARD,-500,CREDIT"})
    void correctionsKeepTheOpeningBalance(AccountType type, BigDecimal delta, Direction direction) {
        var account = new Account();
        account.setType(type);
        account.setOpeningBalance(BigDecimal.TEN);
        var entry = balances.adjust(account, delta, start, "Counted");
        assertThat(entry.getDirection()).isEqualTo(direction);
        assertThat(entry.getAmount()).isEqualByComparingTo(delta.abs());
        assertThat(entry.getSource()).isEqualTo(TransactionSource.ADJUSTMENT);
        assertThat(entry.isTransfer()).isTrue();
        assertThat(account.getOpeningBalance()).isEqualByComparingTo(BigDecimal.TEN);
        verify(txns).save(entry);
    }

    @Test
    void datedCardBalanceUsesOnlyMovementsUpToTheSelectedTime() {
        var account = new Account();
        account.setType(AccountType.CREDIT_CARD);
        account.setOpeningDate(start);
        account.setOpeningBalance(new BigDecimal("1000"));
        var at = start.plusSeconds(3600);
        when(txns.netUpTo(account, start, at, Long.MAX_VALUE)).thenReturn(new BigDecimal("-250"));
        assertThat(balances.at(account, at)).isEqualByComparingTo("1250");
        assertThatThrownBy(() -> balances.at(account, start.minusSeconds(1))).isInstanceOf(BadRequestException.class);
    }
}
