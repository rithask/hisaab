package com.hisaab.accounts.repository;

import com.hisaab.accounts.model.Alert;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AlertRepository extends JpaRepository<Alert, Long> {
    List<Alert> findByDismissedFalseOrderByCreatedAtDesc();

    List<Alert> findByTxnAndDismissedFalse(com.hisaab.transactions.model.Transaction txn);

    long countByDismissedFalse();
}
