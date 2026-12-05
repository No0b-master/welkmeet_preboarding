alter table public.waitlist
  add column if not exists email text,
  add column if not exists lead_tracking_id uuid,
  add column if not exists visitor_session_id uuid;

grant insert (email, lead_tracking_id, visitor_session_id) on public.waitlist to anon, authenticated;

do $$
begin
  if to_regclass('public.admin_users') is null and to_regclass('public.dashboard_admins') is not null then
    alter table public.dashboard_admins rename to admin_users;
  end if;
end;
$$;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text
);

alter table public.admin_users add column if not exists email text;

update public.admin_users as admin
set email = account.email
from auth.users as account
where admin.user_id = account.id and admin.email is null;

do $$
begin
  if to_regclass('public.dashboard_admins') is not null then
    alter table public.dashboard_admins enable row level security;
    revoke all on public.dashboard_admins from public, anon, authenticated;
    insert into public.admin_users (user_id, email)
    select legacy.user_id, account.email
    from public.dashboard_admins as legacy
    join auth.users as account on account.id = legacy.user_id
    on conflict (user_id) do nothing;
  end if;
end;
$$;

alter table public.admin_users alter column email set not null;
create unique index if not exists admin_users_email_unique on public.admin_users (lower(trim(email)));

create table if not exists public.dashboard_visits (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  ip_address inet,
  page_path text not null,
  utm_source varchar(200),
  utm_medium varchar(200),
  utm_campaign varchar(200),
  utm_term varchar(200),
  utm_content varchar(200),
  created_at timestamptz not null default now()
);

create table if not exists public.dashboard_events (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  lead_tracking_id uuid,
  event_type text not null check (event_type in ('host_checked', 'host_unchecked', 'whatsapp_share', 'copy_message')),
  created_at timestamptz not null default now()
);

create index if not exists dashboard_visits_created_at_idx on public.dashboard_visits (created_at desc);
create index if not exists dashboard_events_lead_tracking_id_idx on public.dashboard_events (lead_tracking_id);
create index if not exists waitlist_lead_tracking_id_idx on public.waitlist (lead_tracking_id);

alter table public.admin_users enable row level security;
alter table public.dashboard_visits enable row level security;
alter table public.dashboard_events enable row level security;
alter table public.waitlist enable row level security;

revoke all on public.admin_users, public.dashboard_visits, public.dashboard_events from public, anon, authenticated;
revoke select on public.waitlist from public, anon;
grant select on public.dashboard_visits, public.dashboard_events, public.waitlist to authenticated;
grant insert on public.dashboard_visits, public.dashboard_events to service_role;
grant usage on sequence public.dashboard_visits_id_seq, public.dashboard_events_id_seq to service_role;

create or replace function public.is_dashboard_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users as admin
    join auth.users as account on account.id = admin.user_id
    where admin.user_id = auth.uid() and lower(trim(admin.email)) = lower(trim(account.email))
  );
$$;

revoke all on function public.is_dashboard_admin() from public, anon;
grant execute on function public.is_dashboard_admin() to authenticated;

drop policy if exists "Dashboard admins can read leads" on public.waitlist;
create policy "Dashboard admins can read leads" on public.waitlist for select to authenticated using (public.is_dashboard_admin());

drop policy if exists "Dashboard leads require admin" on public.waitlist;
create policy "Dashboard leads require admin" on public.waitlist as restrictive for select to authenticated using (public.is_dashboard_admin());

drop policy if exists "Dashboard admins can read visits" on public.dashboard_visits;
create policy "Dashboard admins can read visits" on public.dashboard_visits for select to authenticated using (public.is_dashboard_admin());

drop policy if exists "Dashboard visits require admin" on public.dashboard_visits;
create policy "Dashboard visits require admin" on public.dashboard_visits as restrictive for select to authenticated using (public.is_dashboard_admin());

drop policy if exists "Dashboard admins can read events" on public.dashboard_events;
create policy "Dashboard admins can read events" on public.dashboard_events for select to authenticated using (public.is_dashboard_admin());

drop policy if exists "Dashboard events require admin" on public.dashboard_events;
create policy "Dashboard events require admin" on public.dashboard_events as restrictive for select to authenticated using (public.is_dashboard_admin());