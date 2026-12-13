-- Null distinguishes snapshots taken before debts were captured.
alter table networth_snapshot add column payable numeric(14,2);
