-- The weekly price report by email, for people who ask for it. alerts/send.mjs sends it on Sundays, in one email with a weekly summary of their watchlist
-- if they get that too. Apply it before the site that uses it goes live. The site and the alerts before it aren't affected.

-- Off until someone switches it on. `report_at` is when they last switched it on or off, which is the record of them asking. Someone who ticked the box
-- when they signed up has no row until they change a setting: until then the tick is in auth.users, beside the date they signed up.
alter table public.alert_settings add column report boolean not null default false, add column report_at timestamptz;
grant insert (report), update (report) on public.alert_settings to authenticated;

create function public.report_asked() returns trigger language plpgsql security definer set search_path = '' as $$
declare ticked timestamptz := (select u.created_at from auth.users u where u.id = new.user_id and u.raw_user_meta_data ->> 'report' = 'true');
begin
  if tg_op = 'UPDATE' then
    if new.report <> old.report then new.report_at := now(); end if;
  elsif new.report then new.report_at := coalesce(ticked, now());
  elsif ticked is not null then new.report_at := now();
  end if;
  return new;
end $$;
create trigger report_asked before insert or update on public.alert_settings for each row execute function public.report_asked();
revoke execute on function public.report_asked() from public, anon, authenticated;

alter table public.emails drop constraint emails_kind_check, add constraint emails_kind_check check (kind in ('alert', 'summary', 'report', 'test'));

-- Turns every email off. With `report` in p_only it's just the Sunday one: the price report, and the weekly summary that comes in the same email.
-- The code in the link is the only thing needed, so it works without logging in.
drop function public.unsubscribe(uuid);
create function public.unsubscribe(p_token uuid, p_only text default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare sunday boolean := p_only is not distinct from 'report';
begin
  insert into public.alert_settings as s (user_id, email_on, summary, report)
    select p.user_id, sunday, case when not sunday and u.raw_user_meta_data ->> 'weekly' = 'true' then 'weekly' else 'off' end, not sunday and coalesce(u.raw_user_meta_data ->> 'report' = 'true', false)
    from public.alert_people p join auth.users u on u.id = p.user_id where p.token = p_token
    on conflict (user_id) do update set email_on = s.email_on and sunday, report = s.report and not sunday, summary = case when sunday and s.summary = 'weekly' then 'off' else s.summary end;
  return found;
end $$;
revoke execute on function public.unsubscribe(uuid, text) from public;
grant execute on function public.unsubscribe(uuid, text) to anon, authenticated;

-- The same as in 20261231060000_releases.sql, with the tick from signing up and the date of it, and with people who get the report but watch nothing.
create or replace function public.alert_work(p_after uuid default '00000000-0000-0000-0000-000000000000', p_limit int default 100) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'weekly', u.raw_user_meta_data ->> 'weekly' = 'true', 'report', u.raw_user_meta_data ->> 'report' = 'true', 'joined', u.created_at, 'settings', to_jsonb(s) - 'user_id',
    'token', p.token, 'turn', coalesce(p.turn, 0), 'seen', coalesce(p.seen, '{}'), 'price_at', p.price_at, 'summary_at', p.summary_at, 'test_at', p.test_at,
    'watches', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'term', w.term, 'label', w.label, 'links', w.links, 'alert', w.alert, 'target', w.target, 'percent', w.percent, 'shop_id', w.shop_id,
      'count_preorders', w.count_preorders, 'since', extract(epoch from w.created_at)::bigint) order by w.id)
      from public.watches w where w.user_id = u.id and w.kind in ('product', 'release')), '[]'),
    'unsent', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'detail', e.detail) order by e.made_at)
      from public.emails e where e.user_id = u.id and e.sent_at is null and not e.refused and e.made_at > now() - interval '23 hours'), '[]'))
  from auth.users u left join public.alert_settings s on s.user_id = u.id left join public.alert_people p on p.user_id = u.id
  where u.id > p_after and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    and (p.user_id is not null or coalesce(s.report, u.raw_user_meta_data ->> 'report' = 'true', false) or exists (select 1 from public.watches w where w.user_id = u.id and w.kind in ('product', 'release')))
  order by u.id limit p_limit
$$;
