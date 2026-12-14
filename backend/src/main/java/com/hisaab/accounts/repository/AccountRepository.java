package com.hisaab.accounts.repository;

import com.hisaab.accounts.model.Account;
import org.springframework.data.jpa.repository.JpaRepository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface AccountRepository extends JpaRepository<Account, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Account> findLockedById(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<Account> findLockedByLast4AndArchivedFalse(String last4);

    @Query(value = """
            select exists(select from txn where account_id = :id)
                or exists(select from statement_import where account_id = :id)
                or exists(select from card_statement where account_id = :id)
                or exists(select from statement_file where account_id = :id)
            """, nativeQuery = true)
    boolean hasHistory(Long id);

    List<Account> findByLast4AndArchivedFalse(String last4);

    List<Account> findByArchivedFalseOrderByTypeAscNameAsc();

    List<Account> findAllByOrderByArchivedAscTypeAscNameAsc();
}
