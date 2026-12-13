package com.hisaab.accounts.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record BalanceRequest(BigDecimal expected, BigDecimal actual, String reason, Instant at) {}
