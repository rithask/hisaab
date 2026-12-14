-- Keep legacy rows intact. Enforce new writes immediately and validate clean tables.
alter table txn add constraint ledger_amount check (amount > 0 and amount <> 'NaN') not valid,
    add constraint ledger_direction check (direction in ('DEBIT','CREDIT')) not valid,
    add constraint ledger_payer check (paid_by_person_id is null or
        (paid_total is not null and paid_total >= amount and paid_total <> 'NaN')) not valid,
    add constraint ledger_link check (linked_txn_id is null or (linked_txn_id <> id and transfer)) not valid;
alter table account add constraint ledger_card check (
    statement_day between 1 and 31 and due_day between 1 and 31 and credit_limit >= 0
    and bill_amount >= 0 and bill_minimum between 0 and bill_amount
    and notice_amount >= 0 and notice_minimum between 0 and notice_amount) not valid;
alter table settlement add constraint ledger_repayment check (
    amount > 0 and amount <> 'NaN' and direction in ('IN','OUT')
    and status in ('SUGGESTED','CONFIRMED','REJECTED')) not valid;
alter table split_share add constraint ledger_share check (amount > 0 and amount <> 'NaN') not valid;
alter table holding add constraint ledger_holding check (
    quantity > 0 and quantity <> 'NaN' and avg_price >= 0 and avg_price <> 'NaN'
    and last_price >= 0 and prev_close >= 0) not valid;
alter table statement_import_line add constraint ledger_import check (
    direction in ('DEBIT','CREDIT') and decision in ('MERGE','ADD','SKIP')) not valid;

do $$
declare rule record;
begin
    for rule in select conrelid::regclass as relation, conname from pg_constraint
        where connamespace = current_schema()::regnamespace and contype = 'c'
        and not convalidated and conname like 'ledger_%'
    loop
        begin
            execute format('alter table %s validate constraint %I', rule.relation, rule.conname);
        exception when check_violation then
            raise warning 'Review existing rows in % before validating %', rule.relation, rule.conname;
        end;
    end loop;
end $$;

-- Do not pick a winner if historical transfers conflict.
create unique index txn_unique_partner on txn(linked_txn_id) where linked_txn_id is not null;
drop index txn_linked_txn_idx;

-- Hibernate writes the two sides separately. Check the final pair at commit, including
-- the old partner on unlink. Standalone adjustments have no partner to validate.
create function verify_transfer_pair() returns trigger language plpgsql as $$
begin
    if exists (
        select from txn a left join txn b on b.id = a.linked_txn_id
        where a.id in (new.id, old.linked_txn_id) and a.linked_txn_id is not null
          and (b.linked_txn_id is distinct from a.id or a.amount <> b.amount
            or a.direction = b.direction or a.account_id = b.account_id
            or a.account_id is null or b.account_id is null or not b.transfer)
    ) then
        raise exception 'Inconsistent transfer pair' using errcode = '23514';
    end if;
    return null;
end $$;

create constraint trigger transfer_pair_insert after insert on txn
    deferrable initially deferred for each row when (new.linked_txn_id is not null)
    execute function verify_transfer_pair();
create constraint trigger transfer_pair_edit after update of linked_txn_id, amount, direction, account_id, transfer on txn
    deferrable initially deferred for each row when (old.linked_txn_id is not null or new.linked_txn_id is not null)
    execute function verify_transfer_pair();
