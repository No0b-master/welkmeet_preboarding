-- Apply after migrate_dashboard.sql. Existing duplicate emails must be resolved first.
create unique index if not exists waitlist_email_unique
on public.waitlist (lower(trim(email)))
where nullif(trim(email), '') is not null;
