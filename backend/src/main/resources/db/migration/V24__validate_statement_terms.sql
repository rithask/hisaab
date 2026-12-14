-- New bills are already checked. Validate the backfill too, leaving any
-- nonconforming legacy statement intact and visible for manual review.
do $$
begin
    alter table card_statement validate constraint statement_terms;
exception when check_violation then
    raise warning 'Review existing rows in card_statement before validating statement_terms';
end $$;
