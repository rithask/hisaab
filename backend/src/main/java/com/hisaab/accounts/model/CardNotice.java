package com.hisaab.accounts.model;

import jakarta.persistence.Embeddable;

import java.math.BigDecimal;
import java.time.LocalDate;

@Embeddable
public record CardNotice(LocalDate noticeDate, LocalDate noticeDue, BigDecimal noticeAmount, BigDecimal noticeMinimum) {
    public boolean conflictsWith(CardNotice other) {
        return !noticeDate.equals(other.noticeDate) || !noticeDue.equals(other.noticeDue)
                || noticeAmount.compareTo(other.noticeAmount) != 0
                || (noticeMinimum != null && other.noticeMinimum != null && noticeMinimum.compareTo(other.noticeMinimum) != 0);
    }
}
