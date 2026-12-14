package com.hisaab.dataapi.service;

import com.hisaab.accounts.model.Account;
import com.hisaab.common.model.AccountType;
import com.hisaab.dataapi.dto.TokenRequest;
import com.hisaab.dataapi.model.TokenJob;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class TokenPermissionsIT {
    @Autowired ApiTokenService tokens;
    @Autowired EntityManager entities;

    @Test
    void detachedPermissionsSurviveAuthenticationAndLoseOnlyDeletedGrants() {
        var account = new Account();
        account.setType(AccountType.BANK);
        account.setName("Test account");
        account.setOpeningDate(Instant.EPOCH);
        entities.persist(account);
        var created = tokens.create(new TokenRequest("Test", TokenJob.READ_TRANSACTIONS,
                List.of("none"), List.of(account.getId()), false, false));
        entities.flush();
        entities.clear();
        var token = tokens.authenticate(created.token()).orElseThrow();
        entities.flush();
        entities.clear();
        assertThat(token.allowsAccount(account.getId())).isTrue();
        assertThat(token.allowsAccount(-1L)).isFalse();
        assertThat(token.allowsCategory(null)).isTrue();
        assertThat(token.allowsCategory(1L)).isFalse();

        entities.remove(entities.find(Account.class, account.getId()));
        entities.flush();
        entities.clear();
        assertThat(tokens.authenticate(created.token()).orElseThrow().accountLimit()).isEmpty();
        tokens.update(token.getId(), new TokenRequest("Test", TokenJob.READ_TRANSACTIONS, null, null, false, false));
        entities.flush();
        entities.clear();
        var unrestricted = tokens.authenticate(created.token()).orElseThrow();
        assertThat(unrestricted.accountLimit()).isNull();
        assertThat(unrestricted.categoryLimit()).isNull();
    }
}
