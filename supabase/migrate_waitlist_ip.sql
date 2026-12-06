alter table public.waitlist add column if not exists ip_address inet;

create index if not exists dashboard_visits_session_ip_idx
  on public.dashboard_visits (session_id, created_at desc) where ip_address is not null;
create index if not exists waitlist_session_missing_ip_idx
  on public.waitlist (visitor_session_id) where ip_address is null;

create or replace function public.capture_waitlist_ip()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  request_headers jsonb;
  candidate text;
begin
  new.ip_address := null;
  if new.visitor_session_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.visitor_session_id::text, 0));
    select visit.ip_address into new.ip_address
    from public.dashboard_visits as visit
    where visit.session_id = new.visitor_session_id and visit.ip_address is not null
    order by visit.created_at desc, visit.id desc
    limit 1;
  end if;
  if new.ip_address is null then
    begin
      request_headers := coalesce(nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
      foreach candidate in array case
        when request_headers ? 'x-welkmeet-origin-ip' then array[request_headers ->> 'x-welkmeet-origin-ip']
        else array[
          request_headers ->> 'cf-connecting-ip',
          request_headers ->> 'x-real-ip',
          pg_catalog.split_part(request_headers ->> 'x-forwarded-for', ',', 1)
        ]
      end loop
        candidate := pg_catalog.btrim(candidate);
        if candidate ~ '^[0-9a-fA-F:.]+$' then
          begin
            new.ip_address := candidate::inet;
            exit;
          exception when invalid_text_representation then
            null;
          end;
        end if;
      end loop;
    exception when invalid_text_representation then
      null;
    end;
  end if;
  return new;
end;
$$;

create or replace function public.link_visit_ip_to_waitlist()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.ip_address is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.session_id::text, 0));
    update public.waitlist
    set ip_address = new.ip_address
    where visitor_session_id = new.session_id and ip_address is null;
  end if;
  return new;
end;
$$;

revoke all on function public.capture_waitlist_ip() from public, anon, authenticated;
revoke all on function public.link_visit_ip_to_waitlist() from public, anon, authenticated;

drop trigger if exists waitlist_capture_ip on public.waitlist;
create trigger waitlist_capture_ip before insert on public.waitlist
  for each row execute function public.capture_waitlist_ip();

drop trigger if exists visit_link_waitlist_ip on public.dashboard_visits;
create trigger visit_link_waitlist_ip after insert on public.dashboard_visits
  for each row execute function public.link_visit_ip_to_waitlist();

update public.waitlist as lead
set ip_address = (
  select visit.ip_address
  from public.dashboard_visits as visit
  where visit.session_id = lead.visitor_session_id
    and visit.ip_address is not null
    and visit.created_at <= lead.created_at
  order by visit.created_at desc, visit.id desc
  limit 1
)
where lead.ip_address is null and lead.visitor_session_id is not null;