package com.hisaab.people.repository;

import com.hisaab.people.model.Person;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PersonRepository extends JpaRepository<Person, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Person> findLockedById(Long id);

    List<Person> findAllByOrderByNameAsc();
}
