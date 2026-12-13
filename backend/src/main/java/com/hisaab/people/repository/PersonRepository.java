package com.hisaab.people.repository;

import com.hisaab.people.model.Person;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PersonRepository extends JpaRepository<Person, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    java.util.Optional<Person> findLockedById(Long id);

    List<Person> findAllByOrderByNameAsc();
}
