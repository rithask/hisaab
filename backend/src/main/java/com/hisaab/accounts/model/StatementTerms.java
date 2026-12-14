package com.hisaab.accounts.model;

import jakarta.persistence.Embeddable;
import jakarta.persistence.Column;

import java.math.BigDecimal;
import java.time.LocalDate;

@Embeddable
public record StatementTerms(@Column(name = "statement_date") LocalDate statementDate,
                         @Column(name = "due_date") LocalDate dueDate,
                         @Column(name = "amount") BigDecimal amount,
                         @Column(name = "minimum_due") BigDecimal minimumDue) {
    public boolean conflictsWith(StatementTerms other) {
        return !statementDate.equals(other.statementDate) || !dueDate.equals(other.dueDate)
                || amount.compareTo(other.amount) != 0
                || (minimumDue != null && other.minimumDue != null && minimumDue.compareTo(other.minimumDue) != 0);
    }
}
