package com.hisaab.accounts.dto;

import java.math.BigDecimal;

public record BalanceRequest(BigDecimal expected, BigDecimal actual, String reason) {}
