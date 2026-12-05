create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  name text not null check (char_length(trim(name)) between 1 and 100),
  phone text not null check (phone ~ '^[+]?[0-9]{7,15}$'),
  place text not null check (char_length(trim(place)) between 1 and 100),
  ip_address inet,
  ip_guessed_emirate text check (ip_guessed_emirate is null or char_length(ip_guessed_emirate) between 1 and 100),
  wants_to_host boolean not null default false,
  utm_source varchar(200),
  utm_medium varchar(200),
  utm_campaign varchar(200),
  utm_term varchar(200),
  utm_content varchar(200),
  created_at timestamptz not null default now()
);

create unique index if not exists waitlist_phone_unique on public.waitlist (regexp_replace(phone, '[^0-9]', '', 'g'));

alter table public.waitlist enable row level security;
grant insert (name, phone, place, ip_guessed_emirate, wants_to_host, utm_source, utm_medium, utm_campaign, utm_term, utm_content) on public.waitlist to anon, authenticated;
grant usage on sequence public.waitlist_id_seq to anon, authenticated;

create policy "Anyone can join the waitlist"
  on public.waitlist for insert
  to anon, authenticated
  with check (phone is not null);

create or replace function public.get_waitlist_count()
returns bigint language sql stable security definer set search_path = ''
as $$ select count(*) from public.waitlist; $$;

revoke all on function public.get_waitlist_count() from public;
grant execute on function public.get_waitlist_count() to anon, authenticated;