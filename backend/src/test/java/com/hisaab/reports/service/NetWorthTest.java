package com.hisaab.reports.service;

import com.hisaab.reports.dto.NetWorthPointResponse;
import com.hisaab.reports.dto.TotalsResponse;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class NetWorthTest {
    @Test
    void snapshotsDeductBothCreditCardsAndMoneyOwedToPeople() {
        var t = new TotalsResponse(new BigDecimal("50000"), new BigDecimal("10000"), BigDecimal.ZERO,
                new BigDecimal("20000"), BigDecimal.ZERO, new BigDecimal("5000"), new BigDecimal("8000"));
        var point = NetWorthPointResponse.of(LocalDate.of(2026, 1, 1), t.cash(), t.cardOutstanding(),
                t.investments(), t.receivable(), t.payable(), false);
        assertThat(point.netWorth()).isEqualByComparingTo("57000");
        assertThat(t.netWorth()).isEqualByComparingTo(point.netWorth());
    }
}
