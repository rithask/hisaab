-- One confirmation and one bank notice per billing month. Keep the original
-- account columns untouched as upgrade evidence. PDF imports already have history.
create table card_statement (
    id bigserial primary key,
    account_id bigint not null references account(id) on delete restrict,
    statement_date date not null,
    cycle date generated always as (statement_date - (extract(day from statement_date)::int - 1)) stored,
    amount numeric(14,2) not null,
    due_date date,
    minimum_due numeric(14,2),
    confirmed boolean not null,
    raw_email_id bigint references raw_email(id) on delete set null,
    recorded_at timestamptz not null default now(),
    unique(account_id, cycle, confirmed)
);
create index card_statement_message_idx on card_statement(raw_email_id) where raw_email_id is not null;

insert into card_statement(account_id, statement_date, amount, due_date, minimum_due, confirmed)
select id, bill_date, bill_amount, bill_due, bill_minimum, true from account
where bill_date is not null and bill_amount is not null
union all
select id, notice_date, notice_amount, notice_due, notice_minimum, false from account
where notice_date is not null and notice_amount is not null;

alter table card_statement add constraint statement_terms check (
    amount >= 0 and amount <> 'NaN' and minimum_due between 0 and amount
    and due_date > statement_date) not valid;

-- A matching notice may supply missing dates and minimums on an imported bill.
-- Taking the preferred source once per cycle avoids creating any ledger entries.
create view card_bill as
select distinct on (account_id, cycle) account_id, cycle, statement_date, amount, due_date, minimum_due,
       source, statement_import_id, raw_email_id
from (
    select account_id, cycle, statement_date, amount, due_date, minimum_due,
           case when confirmed then 'Confirmed' else 'Notified' end as source,
           null::bigint as statement_import_id, raw_email_id, case when confirmed then 1 else 3 end as priority
    from card_statement
    union all
    select i.account_id, i.period_to - (extract(day from i.period_to)::int - 1), i.period_to,
           i.closing_balance, n.due_date, n.minimum_due, 'Imported', i.id, n.raw_email_id, 2
    from statement_import i
    left join card_statement n on n.account_id=i.account_id and not n.confirmed
        and n.statement_date=i.period_to and n.amount=i.closing_balance
    where i.status='IMPORTED' and i.closing_balance is not null and i.account_id is not null
      and i.period_to <= (now() at time zone 'Asia/Kolkata')::date
) candidates
order by account_id, cycle, priority, statement_date desc, statement_import_id desc;
