create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  name text not null check (char_length(trim(name)) between 1 and 100),
  email text not null check (char_length(trim(email)) between 3 and 254),
  place text not null check (char_length(trim(place)) between 1 and 100),
  created_at timestamptz not null default now()
);

create unique index if not exists waitlist_email_unique on public.waitlist (lower(trim(email)));

alter table public.waitlist enable row level security;
grant insert (name, email, place) on public.waitlist to anon, authenticated;
grant usage on sequence public.waitlist_id_seq to anon, authenticated;

create policy "Anyone can join the waitlist"
  on public.waitlist for insert
  to anon, authenticated
  with check (true);