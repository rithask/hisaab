-- Empty permissions are different from unrestricted access. Deleting the last
-- allowed account/category removes its grant without changing the restriction.
alter table api_token
    add column accounts_restricted boolean not null default true,
    add column categories_restricted boolean not null default true,
    add column include_uncategorised boolean not null default false;

create table api_token_account (
    token_id bigint not null references api_token(id) on delete cascade,
    account_id bigint not null references account(id) on delete cascade,
    primary key (token_id, account_id)
);
create index token_account_idx on api_token_account(account_id);
create table api_token_category (
    token_id bigint not null references api_token(id) on delete cascade,
    category_id bigint not null references category(id) on delete cascade,
    primary key (token_id, category_id)
);
create index token_category_idx on api_token_category(category_id);

update api_token set accounts_restricted = account_ids is not null,
    categories_restricted = category_ids is not null,
    include_uncategorised = exists (
        select from unnest(string_to_array(category_ids, ',')) part where trim(part) = 'none'
    );

-- Only grant IDs that still exist. Keep the original lists untouched for audit.
insert into api_token_account(token_id, account_id)
select distinct t.id, a.id from api_token t
cross join lateral unnest(string_to_array(t.account_ids, ',')) part
join account a on a.id::text = trim(part);

insert into api_token_category(token_id, category_id)
select distinct t.id, c.id from api_token t
cross join lateral unnest(string_to_array(t.category_ids, ',')) part
join category c on c.id::text = trim(part);
