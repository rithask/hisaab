-- A confirmed statement is independent of the ledger and opening balance.
alter table account add column bill_date date;
alter table account add column bill_due date;
alter table account add column bill_amount numeric(14,2);
alter table account add column bill_minimum numeric(14,2);
