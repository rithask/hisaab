# Hisaab database and upgrade checks

The schema at V24 has 34 application tables, Flyway history and one billing view.
PostgreSQL stores money as decimals. The ledger is the source of account movements.
Preserve existing table names for backup compatibility. Use the domain names below in Java.

| Domain | Tables |
| --- | --- |
| Accounts and transactions | `account`, `account_hint`, `txn`, `alert` |
| Billing | `card_statement`, `statement_file`, `statement_import`, `statement_import_line` |
| Shared expenses | `person`, `split_share`, `settlement` |
| Categorisation | `category`, `category_rule`, `category_vote`, `payee_alias`, `tag`, `txn_tag` |
| Inbox and learning | `raw_email` (InboxMessage, including SMS), `sms_template`, `sms_sender`, `learned_example`, `trusted_sender` |
| Monitoring | `budget`, `refund_watch`, `bill_ignore`, `subscription_ignore`, `watch_dismiss` |
| Investments and net worth | `holding`, `mf_scheme`, `networth_snapshot` |
| Configuration and access | `app_setting`, `api_token`, `api_token_account`, `api_token_category` |

## Upgrading from v0.22.0

Take a full backup including statement files. Test restoring it separately before upgrading.
To roll back, restore the original backup alongside the old image. Flyway runs migrations in
order. A failed migration rolls back its own transaction. Earlier migrations can already be committed.

Before upgrading, check for conflicting transfer links. This query should return no rows.
Multiple payments claiming one partner prevent the V20 unique index from being created.
Review the source payments and resolve the links before retrying. Never discard a payment to
satisfy an index.

```sql
select linked_txn_id, count(*)
from txn where linked_txn_id is not null
group by linked_txn_id having count(*) > 1;
```

After upgrading, check the following queries for legacy exceptions. Existing values that fail a
new check are preserved. PostgreSQL checks new and updated rows immediately, so a flagged
record may need correcting before other fields can be edited. Once reviewed, validate the
corresponding constraint with a follow-up Flyway migration.

```sql
select conrelid::regclass, conname, pg_get_constraintdef(oid)
from pg_constraint
where connamespace = current_schema()::regnamespace and not convalidated;

select a.id, a.linked_txn_id
from txn a left join txn b on b.id = a.linked_txn_id
where a.linked_txn_id is not null and
      (b.linked_txn_id is distinct from a.id or a.amount <> b.amount
       or a.direction = b.direction or a.account_id = b.account_id
       or a.account_id is null or b.account_id is null or not a.transfer or not b.transfer);
```

## Ownership and lifecycle

- Archive an account with history. Archive a person once settled. Both remain available
  for history. If editing a past split reopens a balance, it appears in Splits again.
- `card_statement` holds owner confirmations and bank notices by account and calendar
  month. Imported PDFs stay in `statement_import`. The `card_bill` view selects one source
  per cycle in priority order, confirmed, imported, then notified. A notice may enrich an
  identical PDF. Only ledger credits reduce the remaining due. History shows original
  bills, not estimates or historical payment allocations. The old account bill and notice
  fields are preserved at upgrade and no longer updated. Overwritten history cannot be recovered.
- API token access comes from the restriction flags and grant tables. A restricted token
  with zero grants still denies access. Uncategorised access has a separate flag. Legacy
  comma-separated values are retained as upgrade evidence and are no longer authoritative.
- Pair validation runs at commit. Write both transfer sides together. An adjustment or
  an unmatched transfer may legitimately have no partner.

## Running verification

Use only a disposable PostgreSQL database. Set `HISAAB_TEST_DB_URL` to its JDBC URL, set
`DB_USERNAME` and `DB_PASSWORD` as needed and provide a temporary `APP_PASSWORD`.
The test user needs permission to create isolated schemas. From backend run
`TZ=UTC ./mvnw -Dtest='*Test,*IT' test`. The conflicting-link test deliberately exercises
a failed Flyway migration and checks that the original rows survive before a successful retry.

For a release rehearsal, restore the previous database into a disposable instance, compare
all original columns and financial responses before and after startup, restart and verify
Flyway reports no pending work. Dump and restore the upgraded database again. Check the
billing view, grants, constraints and per-table totals. See [performance measurements](performance.md).
