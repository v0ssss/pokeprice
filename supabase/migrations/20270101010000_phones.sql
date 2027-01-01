-- Phone notifications: alerts that pop up on someone's phone or computer, as well as the email or instead of it. alerts/send.mjs sends them.
-- Apply it before the site that uses it goes live. The site and the alerts before it aren't affected.

-- One row for each browser someone turned them on in. The browser makes up the address and the keys. The sender contacts whatever address is in
-- here, so it has to be one of the services browsers use. alerts/phone.mjs has the same list: change both together.
create table public.phones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9-]+\.push\.apple\.com)/[!-~]+$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),  -- these two scramble what we send, so only that browser can read it
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  name text not null check (char_length(name) between 1 and 60),  -- "iPhone", or "Windows computer, Edge"
  made_at timestamptz not null default now()
);
create index phones_of on public.phones (user_id);

-- People only ever reach their own, and nobody needs the keys back. Saving one goes through save_phone().
alter table public.phones enable row level security;
create policy own_phones on public.phones for select to authenticated using (user_id = (select auth.uid()));
create policy remove_own_phones on public.phones for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.phones from anon, authenticated;
grant select (id, endpoint, name, made_at), delete on public.phones to authenticated;
grant select, delete on public.phones to service_role;

-- Saves this browser. A browser has one address, so if someone else turned them on in it before, it's now this person's. Keeps the newest 10.
create function public.save_phone(p_endpoint text, p_p256dh text, p_auth text, p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); saved uuid;
begin
  if me is null then raise exception 'login needed' using errcode = 'PT401'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  insert into public.phones as p (user_id, endpoint, p256dh, auth, name) values (me, p_endpoint, p_p256dh, p_auth, p_name)
    on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, name = excluded.name, made_at = now() returning p.id into saved;
  delete from public.phones where user_id = me and id <> saved
    and id not in (select x.id from public.phones x where x.user_id = me and x.id <> saved order by x.made_at desc, x.id limit 9);
  return saved;
end $$;
revoke execute on function public.save_phone(text, text, text, text) from public, anon;
grant execute on function public.save_phone(text, text, text, text) to authenticated;

-- One alert can go out by email, to phones, or both. `sent_at` is still when the email service accepted it.
alter table public.emails add column by_email boolean not null default true, add column by_phone boolean not null default false,
  add column phoned_at timestamptz;  -- empty until a phone's notification service accepts it

-- The same as in 20261230000000_alerts.sql, with how each one goes out.
create or replace function public.record_alerts(p_user uuid, p_turn int, p_seen jsonb, p_emails jsonb default '[]', p_hits bigint[] default '{}',
  p_price_at timestamptz default null, p_summary_at timestamptz default null, p_tested boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  insert into public.alert_people (user_id) values (p_user) on conflict do nothing;
  update public.alert_people set turn = turn + 1, seen = p_seen, price_at = coalesce(p_price_at, price_at), summary_at = coalesce(p_summary_at, summary_at),
    test_at = case when p_tested then null else test_at end where user_id = p_user and turn = p_turn returning token into code;
  if code is null then return null; end if;
  update public.watches set alert = null, hit_at = now() where user_id = p_user and id = any (p_hits) and alert = 'target';
  insert into public.emails (id, user_id, kind, detail, by_email, by_phone)
    select (e ->> 'id')::uuid, p_user, e ->> 'kind', e -> 'detail', coalesce((e ->> 'by_email')::boolean, true), coalesce((e ->> 'by_phone')::boolean, false) from jsonb_array_elements(p_emails) e;
  return code;
end $$;

-- The same as in 20270101000000_price_report.sql, with each person's phones, and with which way an alert still has to go.
create or replace function public.alert_work(p_after uuid default '00000000-0000-0000-0000-000000000000', p_limit int default 100) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'weekly', u.raw_user_meta_data ->> 'weekly' = 'true', 'report', u.raw_user_meta_data ->> 'report' = 'true', 'joined', u.created_at, 'settings', to_jsonb(s) - 'user_id',
    'token', p.token, 'turn', coalesce(p.turn, 0), 'seen', coalesce(p.seen, '{}'), 'price_at', p.price_at, 'summary_at', p.summary_at, 'test_at', p.test_at,
    'phones', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth) order by d.made_at, d.id) from public.phones d where d.user_id = u.id), '[]'),
    'watches', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'term', w.term, 'label', w.label, 'links', w.links, 'alert', w.alert, 'target', w.target, 'percent', w.percent, 'shop_id', w.shop_id,
      'count_preorders', w.count_preorders, 'since', extract(epoch from w.created_at)::bigint) order by w.id)
      from public.watches w where w.user_id = u.id and w.kind in ('product', 'release')), '[]'),
    'unsent', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'detail', e.detail, 'by_email', e.by_email and e.sent_at is null and not e.refused, 'by_phone', e.by_phone and e.phoned_at is null) order by e.made_at)
      from public.emails e where e.user_id = u.id and (e.by_email and e.sent_at is null and not e.refused or e.by_phone and e.phoned_at is null) and e.made_at > now() - interval '23 hours'), '[]'))
  from auth.users u left join public.alert_settings s on s.user_id = u.id left join public.alert_people p on p.user_id = u.id
  where u.id > p_after and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    and (p.user_id is not null or coalesce(s.report, u.raw_user_meta_data ->> 'report' = 'true', false) or exists (select 1 from public.watches w where w.user_id = u.id and w.kind in ('product', 'release')))
  order by u.id limit p_limit
$$;
