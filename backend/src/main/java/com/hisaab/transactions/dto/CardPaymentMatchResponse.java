package com.hisaab.transactions.dto;

import com.hisaab.common.model.Direction;
import java.time.Instant;

public record CardPaymentMatchResponse(Long id, Direction direction, Instant occurredAt,
                                       String counterparty, boolean linked) {}
