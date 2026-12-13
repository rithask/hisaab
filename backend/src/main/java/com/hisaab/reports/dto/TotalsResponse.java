package com.hisaab.reports.dto;

import java.math.BigDecimal;

public record TotalsResponse(BigDecimal cash, BigDecimal cardOutstanding, BigDecimal cardLimit, BigDecimal investments,
                             BigDecimal invested, BigDecimal receivable, BigDecimal payable) {
    public BigDecimal netWorth() {
        return netWorth(cash, cardOutstanding, investments, receivable, payable);
    }

    static BigDecimal netWorth(BigDecimal cash, BigDecimal cards, BigDecimal investments,
                               BigDecimal receivable, BigDecimal payable) {
        return cash.add(investments).add(receivable).subtract(payable).subtract(cards);
    }
}
