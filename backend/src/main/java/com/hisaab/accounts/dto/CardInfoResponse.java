package com.hisaab.accounts.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CardInfoResponse(BigDecimal creditLimit, BigDecimal outstanding, BigDecimal available,
                               BigDecimal utilizationPct, LocalDate lastStatement, LocalDate nextStatement,
                               LocalDate dueDate, long daysToDue, BigDecimal spentThisCycle,
                               BigDecimal paidSinceStatement, BigDecimal statementAmount,
                               BigDecimal remainingDue, BigDecimal minimumDue, String statementSource) {}
