package com.hisaab;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import org.springframework.dao.DataIntegrityViolationException;

@EnabledIfEnvironmentVariable(named = "HISAAB_TEST_DB_URL", matches = "jdbc:postgresql:.*")
class DatabaseMigrationIT {
    private final String url = System.getenv("HISAAB_TEST_DB_URL");
    private final String user = System.getenv().getOrDefault("DB_USERNAME", System.getProperty("user.name"));
    private final String password = System.getenv().getOrDefault("DB_PASSWORD", "");
    private final String schema = "upgrade_" + UUID.randomUUID().toString().replace("-", "");

    private Flyway migrations(String target) {
        return Flyway.configure().dataSource(url, user, password).schemas(schema).target(target).load();
    }

    @Test
    void upgradeFromReleasedSchemaPreservesHistoryAndCanRestart() {
        try (var connection = new SingleConnectionDataSource(url, user, password, true)) {
            var db = new JdbcTemplate(connection);
            try {
                migrations("18").migrate();
                db.execute("set search_path to " + schema);
                db.execute("""
                        insert into account(id,name,type,opening_date,bill_date,bill_due,bill_amount,notice_date,notice_due,notice_amount)
                        values (901,'Test card','CREDIT_CARD',now(),'2026-02-01','2026-02-21',90,'2026-01-01','2026-01-21',45);
                        insert into txn(id,account_id,direction,amount,occurred_at,source)
                        values (902,901,'DEBIT',90.01,now(),'MANUAL');
                        insert into person(id,name) values (903,'Test person');
                        insert into split_share(txn_id,person_id,method,amount) values (902,903,'EXACT',10);
                        insert into settlement(person_id,amount,settled_at,status) values (903,5,now(),'CONFIRMED');
                        insert into api_token(name,job,token_hash,hint,account_ids,category_ids)
                        values ('Scoped','READ_TRANSACTIONS','test1','test','901,99999','none'),
                               ('Empty','READ_TOTALS','test2','test','',''),('All','READ_TOTALS','test3','test',null,null);
                        """);
                String ledger = "select to_jsonb(t)::text from txn t where id=902";
                String before = db.queryForObject(ledger, String.class);
                var latest = migrations("latest");
                latest.migrate();
                latest.validate();
                assertThatThrownBy(() -> db.update("delete from account where id=901"))
                        .isInstanceOf(DataIntegrityViolationException.class);
                assertThatThrownBy(() -> db.update("delete from person where id=903"))
                        .isInstanceOf(DataIntegrityViolationException.class);
                assertThat(latest.migrate().migrationsExecuted).isZero();
                assertThat(db.queryForObject(ledger, String.class)).isEqualTo(before);
                assertThat(db.queryForObject("select sum(amount) from split_share", Integer.class)).isEqualTo(10);
                assertThat(db.queryForObject("select sum(amount) from settlement", Integer.class)).isEqualTo(5);
            } finally {
                db.execute("drop schema if exists " + schema + " cascade");
            }
        }
    }
}
