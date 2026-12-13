package com.hisaab.accounts.repository;

import com.hisaab.accounts.model.Account;
import org.springframework.data.jpa.repository.JpaRepository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface AccountRepository extends JpaRepository<Account, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Account> findLockedById(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<Account> findLockedByLast4AndArchivedFalse(String last4);

    List<Account> findByLast4AndArchivedFalse(String last4);

    List<Account> findByArchivedFalseOrderByTypeAscNameAsc();

    List<Account> findAllByOrderByArchivedAscTypeAscNameAsc();
}
