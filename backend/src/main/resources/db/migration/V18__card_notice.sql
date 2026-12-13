-- A bill notification describes a statement, never a movement of money.
alter table account
    add column notice_date date,
    add column notice_due date,
    add column notice_amount numeric(14,2),
    add column notice_minimum numeric(14,2);
