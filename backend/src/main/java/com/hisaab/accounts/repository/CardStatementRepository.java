package com.hisaab.accounts.repository;

import com.hisaab.accounts.model.CardStatement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface CardStatementRepository extends JpaRepository<CardStatement, Long> {
    Optional<CardStatement> findByAccountIdAndCycleAndConfirmed(Long accountId, LocalDate cycle, boolean confirmed);
    Optional<CardStatement> findFirstByAccountIdAndConfirmedOrderByCycleDesc(Long accountId, boolean confirmed);
}
