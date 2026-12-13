package com.hisaab.transactions.dto;

import com.hisaab.common.model.Direction;
import java.math.BigDecimal;
import java.time.Instant;

public record ActivityFilter(Long accountId, Long categoryId, Boolean uncategorized, String tag, String q,
                             Instant from, Instant to, Boolean includeTransfers, Direction direction,
                             BigDecimal minAmount, BigDecimal maxAmount, String merchant, Boolean personal) {
    public static ActivityFilter recent() {
        return new ActivityFilter(null, null, null, null, null, null, null, false, null, null, null, null, null);
    }

    public static ActivityFilter uncategorizedSince(Instant since) {
        return new ActivityFilter(null, null, true, null, null, since, null, false, Direction.DEBIT, null, null, null, null);
    }
}
