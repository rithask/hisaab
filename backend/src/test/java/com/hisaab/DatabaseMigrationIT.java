package com.hisaab;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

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
    void conflictingLegacyLinksAbortTheMigrationWithoutChoosingOrLosingAPayment() {
        try (var connection = new SingleConnectionDataSource(url, user, password, true)) {
            var db = new JdbcTemplate(connection);
            try {
                migrations("18").migrate();
                db.execute("set search_path to " + schema);
                db.execute("""
                        insert into account(id,name,type,opening_date) values (901,'Test bank','BANK',now());
                        insert into txn(id,account_id,direction,amount,occurred_at,source,transfer,linked_txn_id)
                        values (1,901,'CREDIT',10,now(),'MANUAL',true,null),
                               (2,901,'DEBIT',10,now(),'MANUAL',true,1),
                               (3,901,'DEBIT',10,now(),'MANUAL',true,1);
                        """);
                var latest = migrations("latest");
                assertThatThrownBy(latest::migrate).hasStackTraceContaining("txn_unique_partner");
                assertThat(db.queryForObject("select count(*) from txn where linked_txn_id=1", Integer.class)).isEqualTo(2);
                assertThat(db.queryForObject("select count(*) from txn", Integer.class)).isEqualTo(3);
                // Simulate an owner reviewing and unlinking the conflicting rows.
                db.update("update txn set linked_txn_id=null");
                latest.migrate();
                latest.validate();
                assertThat(db.queryForObject("select sum(amount) from txn", Integer.class)).isEqualTo(30);
            } finally {
                db.execute("drop schema if exists " + schema + " cascade");
            }
        }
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
                        insert into category(id,name,kind) values (9901,'Test category','EXPENSE');
                        insert into api_token(name,job,token_hash,hint,account_ids,category_ids)
                        values ('Scoped','READ_TRANSACTIONS','test1','test','901,99999','9901,none,9901,99999'),
                               ('Empty','READ_TOTALS','test2','test','',''),('All','READ_TOTALS','test3','test',null,null);
                        """);
                // A sub-paisa value could previously round to zero. Preserve it for review.
                db.execute("insert into txn(id,account_id,direction,amount,occurred_at,source) values (904,901,'DEBIT',0,now(),'MANUAL')");
                db.execute("""
                        insert into account(id,name,type,opening_date) values (905,'Test bank','BANK',now());
                        insert into txn(id,account_id,direction,amount,occurred_at,source,transfer,linked_txn_id)
                        values (906,901,'CREDIT',10,now(),'MANUAL',true,907),(907,905,'DEBIT',10,now(),'MANUAL',true,906);
                        """);
                String ledger = "select to_jsonb(t)::text from txn t where id=902";
                String before = db.queryForObject(ledger, String.class);
                var latest = migrations("latest");
                latest.migrate();
                latest.validate();
                assertThat(db.queryForList("""
                        select conname from pg_constraint where connamespace=current_schema()::regnamespace
                        and not convalidated
                        """, String.class)).containsExactly("ledger_amount");
                assertThat(db.queryForList("select account_id from api_token_account", Long.class)).containsExactly(901L);
                assertThat(db.queryForList("select category_id from api_token_category", Long.class)).containsExactly(9901L);
                assertThat(db.queryForList("select name from api_token where include_uncategorised", String.class))
                        .containsExactly("Scoped");
                db.update("delete from category where id=9901");
                assertThat(db.queryForObject("select count(*) from api_token_category", Integer.class)).isZero();
                assertThat(db.queryForList("select name from api_token where accounts_restricted and categories_restricted",
                        String.class)).containsExactlyInAnyOrder("Scoped", "Empty");
                assertThat(db.queryForObject("select count(*) from api_token where not accounts_restricted and not categories_restricted",
                        Integer.class)).isEqualTo(1);
                assertThat(db.queryForList("select amount from card_bill where account_id=901 order by cycle", Integer.class))
                        .containsExactly(45, 90);
                assertThat(db.queryForObject("select amount from txn where id=904", Integer.class)).isZero();
                for (String sql : new String[] {
                        "update txn set amount=0 where id=902",
                        "update txn set direction='BAD' where id=902",
                        "update txn set transfer=true, linked_txn_id=id where id=902",
                        "update txn set amount=11 where id=906",
                        "update txn set linked_txn_id=null where id=907",
                        "update txn set linked_txn_id=906, transfer=true where id=902",
                        "update settlement set amount=-1",
                        "update account set due_day=32 where id=901",
                        "update account set bill_minimum=100 where id=901"
                }) assertThatThrownBy(() -> db.update(sql)).isInstanceOf(DataIntegrityViolationException.class);
                assertThat(db.update("update txn set amount=11 where id in (906,907)")).isEqualTo(2);
                assertThat(db.update("update txn set linked_txn_id=null,transfer=false where id in (906,907)")).isEqualTo(2);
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
