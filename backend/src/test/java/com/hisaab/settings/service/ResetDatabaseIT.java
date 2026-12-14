package com.hisaab.settings.service;

import com.hisaab.settings.model.ResetPart;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"spring.datasource.url=${HISAAB_TEST_DB_URL}", "app.prices.enabled=false"})
@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
@Transactional
class ResetDatabaseIT {
    @Autowired JdbcTemplate db;

    @Test
    void explicitResetClearsLinkedPaymentsAndBillsWithoutExpandingTokenAccess() {
        db.execute("""
                insert into account(id,name,type,opening_date)
                values (-1,'Bank','BANK',now()),(-2,'Card','CREDIT_CARD',now());
                insert into card_statement(account_id,statement_date,amount,confirmed) values (-2,current_date,10,true);
                insert into txn(id,account_id,direction,amount,occurred_at,source,transfer,linked_txn_id)
                values (-3,-1,'DEBIT',10,now(),'MANUAL',true,-4),(-4,-2,'CREDIT',10,now(),'MANUAL',true,-3);
                insert into api_token(id,name,job,token_hash,hint) values (-5,'Test','READ_BALANCES','test-reset','test');
                insert into api_token_account(token_id,account_id) values (-5,-1);
                set constraints all immediate;
                """);
        ResetService.statements(ResetService.withNeeded(List.of(ResetPart.DATA))).forEach(db::update);
        assertThat(db.queryForObject("select count(*) from account", Integer.class)).isZero();
        assertThat(db.queryForObject("select count(*) from txn", Integer.class)).isZero();
        assertThat(db.queryForObject("select count(*) from card_statement", Integer.class)).isZero();
        assertThat(db.queryForObject("select accounts_restricted from api_token where id=-5", Boolean.class)).isTrue();
        assertThat(db.queryForObject("select count(*) from api_token_account", Integer.class)).isZero();
    }
}
