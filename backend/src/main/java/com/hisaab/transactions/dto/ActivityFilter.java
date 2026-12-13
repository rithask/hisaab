package com.hisaab.transactions.dto;

import com.hisaab.common.model.Direction;
import java.math.BigDecimal;
import java.time.Instant;

public record ActivityFilter(Long accountId, Long categoryId, Boolean uncategorized, String tag, String q,
                             Instant from, Instant to, Boolean includeTransfers, Direction direction,
                             BigDecimal minAmount, BigDecimal maxAmount, String merchant, Boolean personal) {}
