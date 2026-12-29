-- Email alerts. The site saves what people want to hear about. alerts/send.mjs does the sending, with the secret key.

-- An item's own alert. It beats the general settings below, and without one they apply.
alter table public.watches
  add column alert text check (alert in ('target', 'percent', 'stock', 'any')),
  add column percent numeric(4,1) check (percent between 1 and 90),
  add column hit_at timestamptz;  -- when its target email went out, which also switched that alert off
update public.watches set alert = 'target' where target is not null;
alter table public.watches add constraint whole_alert check (
  (alert <> 'target' or target is not null) and (alert <> 'percent' or percent is not null) and (kind = 'product' or alert is null));
grant insert (alert, percent), update (alert, percent) on public.watches to authenticated;

-- An item with an alert switched on hasn't been hit yet, so saving one again starts it afresh.
create function public.arm_alert() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.alert is not null then new.hit_at := null; end if;
  return new;
end $$;
create trigger arm_alert before insert or update on public.watches for each row execute function public.arm_alert();
revoke execute on function public.arm_alert() from public, anon, authenticated;

-- What to email about everything else someone watches. No row means these defaults.
-- docs/account.js and alerts/plan.mjs have the same ones: change all three together.
create table public.alert_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  email_on boolean not null default true,
  drops boolean not null default true,
  rises boolean not null default false,
  targets boolean not null default true,
  percent_on boolean not null default true,
  percent numeric(4,1) not null default 10 check (percent between 1 and 90),
  back_in_stock boolean not null default true,
  preorders boolean not null default false,
  summary text not null default 'off' check (summary in ('off', 'daily', 'weekly')),
  frequency text not null default 'daily' check (frequency in ('daily', 'instant'))
);

-- Every email made for someone. It's saved before it's sent, so a run that stops halfway can't send it twice.
create table public.emails (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('alert', 'summary', 'test')),
  detail jsonb not null,                    -- the items and prices in it
  made_at timestamptz not null default now(),
  sent_at timestamptz,                      -- empty until the email service accepts it
  refused boolean not null default false    -- the email service won't ever take this one
);
create index emails_of on public.emails (user_id, made_at desc);

-- What the sender remembers about each person. Nobody else can read it.
create table public.alert_people (
  user_id uuid primary key references auth.users on delete cascade,
  token uuid not null unique default gen_random_uuid(),  -- in every email's unsubscribe link
  turn int not null default 0,                           -- goes up each time, so two runs at once can't both send
  seen jsonb not null default '{}',                      -- each item's price and stock when last looked at
  price_at timestamptz,                                  -- last email about prices
  summary_at timestamptz,
  test_at timestamptz                                    -- asked for a test email
);

alter table public.alert_settings enable row level security;
alter table public.emails enable row level security;
alter table public.alert_people enable row level security;
create policy own_settings on public.alert_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy read_own_emails on public.emails for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.alert_settings, public.emails, public.alert_people from anon, authenticated;
grant select on public.alert_settings, public.emails to authenticated;
grant insert (email_on, drops, rises, targets, percent_on, percent, back_in_stock, preorders, summary, frequency),
  update (email_on, drops, rises, targets, percent_on, percent, back_in_stock, preorders, summary, frequency) on public.alert_settings to authenticated;
grant select, update, delete on public.emails to service_role;

-- ---------- for people using the site ----------

-- Turns every alert and summary off. The code in the link is the only thing needed, so it works without logging in.
create function public.unsubscribe(p_token uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.alert_settings (user_id, email_on, summary)
    select p.user_id, false, case when u.raw_user_meta_data ->> 'weekly' = 'true' then 'weekly' else 'off' end
    from public.alert_people p join auth.users u on u.id = p.user_id where p.token = p_token
    on conflict (user_id) do update set email_on = false;
  return found;
end $$;
revoke execute on function public.unsubscribe(uuid) from public;
grant execute on function public.unsubscribe(uuid) to anon, authenticated;

-- One test email an hour.
create function public.ask_for_test_email() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login needed' using errcode = 'PT401'; end if;
  if exists (select 1 from public.emails where user_id = auth.uid() and kind = 'test' and made_at > now() - interval '1 hour') then
    raise exception 'one an hour' using errcode = 'PT429';
  end if;
  insert into public.alert_people (user_id, test_at) values (auth.uid(), now()) on conflict (user_id) do update set test_at = now();
end $$;
revoke execute on function public.ask_for_test_email() from public, anon;
grant execute on function public.ask_for_test_email() to authenticated;

-- ---------- for the sender only ----------

-- Everyone who might need an email, with all it takes to decide. Unconfirmed addresses are never in here.
create function public.alert_work(p_after uuid default '00000000-0000-0000-0000-000000000000', p_limit int default 100) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'weekly', u.raw_user_meta_data ->> 'weekly' = 'true', 'settings', to_jsonb(s) - 'user_id',
    'token', p.token, 'turn', coalesce(p.turn, 0), 'seen', coalesce(p.seen, '{}'), 'price_at', p.price_at, 'summary_at', p.summary_at, 'test_at', p.test_at,
    'watches', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'term', w.term, 'label', w.label, 'links', w.links, 'alert', w.alert, 'target', w.target, 'percent', w.percent) order by w.id)
      from public.watches w where w.user_id = u.id and w.kind = 'product'), '[]'),
    'unsent', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'detail', e.detail) order by e.made_at)
      from public.emails e where e.user_id = u.id and e.sent_at is null and not e.refused and e.made_at > now() - interval '23 hours'), '[]'))
  from auth.users u left join public.alert_settings s on s.user_id = u.id left join public.alert_people p on p.user_id = u.id
  where u.id > p_after and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    and (p.user_id is not null or exists (select 1 from public.watches w where w.user_id = u.id and w.kind = 'product'))
  order by u.id limit p_limit
$$;

-- Saves everything about one person's turn at once: what was seen, which target alerts are now used up, and the emails to send.
-- Gives back their unsubscribe code, or nothing if another run got there first.
create function public.record_alerts(p_user uuid, p_turn int, p_seen jsonb, p_emails jsonb default '[]', p_hits bigint[] default '{}',
  p_price_at timestamptz default null, p_summary_at timestamptz default null, p_tested boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  insert into public.alert_people (user_id) values (p_user) on conflict do nothing;
  update public.alert_people set turn = turn + 1, seen = p_seen, price_at = coalesce(p_price_at, price_at), summary_at = coalesce(p_summary_at, summary_at),
    test_at = case when p_tested then null else test_at end where user_id = p_user and turn = p_turn returning token into code;
  if code is null then return null; end if;
  update public.watches set alert = null, hit_at = now() where user_id = p_user and id = any (p_hits) and alert = 'target';
  insert into public.emails (id, user_id, kind, detail)
    select (e ->> 'id')::uuid, p_user, e ->> 'kind', e -> 'detail' from jsonb_array_elements(p_emails) e;
  return code;
end $$;

revoke execute on function public.alert_work(uuid, int), public.record_alerts(uuid, int, jsonb, jsonb, bigint[], timestamptz, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.alert_work(uuid, int), public.record_alerts(uuid, int, jsonb, jsonb, bigint[], timestamptz, timestamptz, boolean) to service_role;
