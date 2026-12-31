-- Someone can ask to hear when a release's pre-orders open, such as anything in Flowing Fists. It's saved under its name in releases.json.
-- Apply it before the site that uses it goes live. The site and the alerts before it aren't affected.
alter table public.watches
  drop constraint watches_kind_check,
  add constraint watches_kind_check check (kind in ('product', 'search', 'release'));

-- The same as in 20261231030000_count_preorders.sql, with the releases as well, and each watch's kind and when it was saved.
create or replace function public.alert_work(p_after uuid default '00000000-0000-0000-0000-000000000000', p_limit int default 100) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'weekly', u.raw_user_meta_data ->> 'weekly' = 'true', 'settings', to_jsonb(s) - 'user_id',
    'token', p.token, 'turn', coalesce(p.turn, 0), 'seen', coalesce(p.seen, '{}'), 'price_at', p.price_at, 'summary_at', p.summary_at, 'test_at', p.test_at,
    'watches', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'term', w.term, 'label', w.label, 'links', w.links, 'alert', w.alert, 'target', w.target, 'percent', w.percent, 'shop_id', w.shop_id,
      'count_preorders', w.count_preorders, 'since', extract(epoch from w.created_at)::bigint) order by w.id)
      from public.watches w where w.user_id = u.id and w.kind in ('product', 'release')), '[]'),
    'unsent', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'detail', e.detail) order by e.made_at)
      from public.emails e where e.user_id = u.id and e.sent_at is null and not e.refused and e.made_at > now() - interval '23 hours'), '[]'))
  from auth.users u left join public.alert_settings s on s.user_id = u.id left join public.alert_people p on p.user_id = u.id
  where u.id > p_after and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    and (p.user_id is not null or exists (select 1 from public.watches w where w.user_id = u.id and w.kind in ('product', 'release')))
  order by u.id limit p_limit
$$;
