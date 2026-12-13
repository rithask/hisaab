package com.hisaab.transactions.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** A null selection requests a new entry on that side. Both choices follow review of the same matches. */
public record CardPaymentRequest(Long sourceId, Long cardId, BigDecimal amount, Instant paidAt,
                                 List<Long> reviewedIds, Long debitId, Long creditId) {}
