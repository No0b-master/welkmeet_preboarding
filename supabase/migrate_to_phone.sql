alter table public.waitlist add column if not exists phone text;
alter table public.waitlist alter column email drop not null;

alter table public.waitlist drop constraint if exists waitlist_phone_format;
alter table public.waitlist add constraint waitlist_phone_format
  check (phone is null or phone ~ '^[+]?[0-9]{7,15}$');

create unique index if not exists waitlist_phone_unique
  on public.waitlist (regexp_replace(phone, '[^0-9]', '', 'g'));

revoke insert on public.waitlist from anon, authenticated;
revoke insert (email) on public.waitlist from anon, authenticated;
grant insert (name, phone, place) on public.waitlist to anon, authenticated;

drop policy if exists "Anyone can join the waitlist" on public.waitlist;
create policy "Anyone can join the waitlist"
  on public.waitlist for insert
  to anon, authenticated
  with check (phone is not null);