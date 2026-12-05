alter table public.waitlist
  add column if not exists ip_guessed_emirate text check (ip_guessed_emirate is null or char_length(ip_guessed_emirate) between 1 and 100),
  add column if not exists wants_to_host boolean not null default false;

grant insert (ip_guessed_emirate, wants_to_host) on public.waitlist to anon, authenticated;

create or replace function public.get_waitlist_count()
returns bigint language sql stable security definer set search_path = ''
as $$ select count(*) from public.waitlist; $$;

revoke all on function public.get_waitlist_count() from public;
grant execute on function public.get_waitlist_count() to anon, authenticated;