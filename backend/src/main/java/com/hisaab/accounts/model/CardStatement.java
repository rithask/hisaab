package com.hisaab.accounts.model;

import jakarta.persistence.*;
import lombok.Getter;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Getter
public class CardStatement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long accountId;
    private boolean confirmed;
    private Long rawEmailId;
    private Instant recordedAt;

    @Column(insertable = false, updatable = false)
    private LocalDate cycle;

    @Embedded
    private StatementTerms terms;

    protected CardStatement() {}

    public CardStatement(Long accountId, boolean confirmed) {
        this.accountId = accountId;
        this.confirmed = confirmed;
    }

    public void record(StatementTerms terms, Long messageId) {
        this.terms = terms;
        this.rawEmailId = messageId;
        this.recordedAt = Instant.now();
    }
}
