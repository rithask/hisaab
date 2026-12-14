alter table person add column archived boolean not null default false;

alter table txn drop constraint txn_account_id_fkey,
    add foreign key (account_id) references account(id) on delete restrict;
alter table statement_import drop constraint statement_import_account_id_fkey,
    add foreign key (account_id) references account(id) on delete restrict;
alter table statement_file drop constraint statement_file_account_id_fkey,
    add foreign key (account_id) references account(id) on delete restrict;
alter table split_share drop constraint split_share_person_id_fkey,
    add foreign key (person_id) references person(id) on delete restrict;
alter table settlement drop constraint settlement_person_id_fkey,
    add foreign key (person_id) references person(id) on delete restrict;
