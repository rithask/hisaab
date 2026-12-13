package com.hisaab.transactions.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record ActivityPageResponse(List<TransactionResponse> items, int page, int size, long total, boolean hasMore,
                                   BigDecimal expense, BigDecimal income, Map<LocalDate, BigDecimal> dailyExpense) {}
