package com.hisaab.people.service;

import com.hisaab.common.exception.BadRequestException;
import com.hisaab.people.dto.SettlementRequest;
import com.hisaab.people.model.Person;
import com.hisaab.people.model.SettlementDirection;
import com.hisaab.people.repository.PersonRepository;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class SettlementIT {
    @Autowired PeopleService service;
    @Autowired PersonRepository people;

    @Test
    void replayOfAnUntrackedPaymentRequiresAFreshBalance() {
        var person = new Person();
        person.setName("Example");
        people.save(person);
        var request = new SettlementRequest(person.getId(), SettlementDirection.OUT, BigDecimal.TEN,
                null, null, null, BigDecimal.ZERO);
        service.record(request);
        assertThatThrownBy(() -> service.record(request)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("balance changed");
    }
}
