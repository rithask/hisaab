-- Read the newest matching alerts directly, retaining the status prefix for counts.
create index raw_email_status_received_idx on raw_email(status, received_at);
drop index raw_email_status_idx;
