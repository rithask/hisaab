package com.hisaab.accounts.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CardBillResponse(LocalDate date, BigDecimal total, LocalDate due, BigDecimal minimum, String source) {}
