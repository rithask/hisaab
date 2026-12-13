package com.hisaab.accounts.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CardStatementRequest(LocalDate date, LocalDate due, BigDecimal amount, BigDecimal minimum) {}
