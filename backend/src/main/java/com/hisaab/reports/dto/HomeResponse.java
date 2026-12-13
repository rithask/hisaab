package com.hisaab.reports.dto;

import com.hisaab.accounts.dto.AccountResponse;
import com.hisaab.transactions.dto.TransactionResponse;
import java.math.BigDecimal;
import java.util.List;

public record HomeResponse(DashboardTotalsResponse totals, List<AccountResponse> accounts, BigDecimal expense,
                           List<CategoryTotalResponse> expenseByCategory, DashboardCountsResponse counts,
                           List<TransactionResponse> recent) {}
