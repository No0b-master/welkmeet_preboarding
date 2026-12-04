alter table public.waitlist
  add column if not exists utm_source varchar(200),
  add column if not exists utm_medium varchar(200),
  add column if not exists utm_campaign varchar(200),
  add column if not exists utm_term varchar(200),
  add column if not exists utm_content varchar(200);

grant insert (utm_source, utm_medium, utm_campaign, utm_term, utm_content)
  on public.waitlist to anon, authenticated;