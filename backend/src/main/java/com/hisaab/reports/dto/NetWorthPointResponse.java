package com.hisaab.reports.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record NetWorthPointResponse(LocalDate day, BigDecimal netWorth, BigDecimal cash, BigDecimal cardDues, BigDecimal investments,
                                    BigDecimal receivable, BigDecimal payable, boolean estimated) {
    public static NetWorthPointResponse of(LocalDate day, BigDecimal cash, BigDecimal dues, BigDecimal investments,
                                           BigDecimal receivable, BigDecimal payable, boolean estimated) {
        return new NetWorthPointResponse(day, TotalsResponse.netWorth(cash, dues, investments, receivable, payable),
                cash, dues, investments, receivable, payable, estimated);
    }
}
