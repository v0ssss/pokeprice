-- Watching a product at one shop. An empty shop_id means every shop, as before.
-- The live site keeps working after this step alone, so it goes first. 20261231020000_one_shop_only.sql finishes the job once the new site is live.
alter table public.watches
  add column shop_id text check (shop_id ~ '^[a-z0-9-]{1,60}$'),  -- the shop's id in stores.json, which stays the same when a shop changes its name
  add constraint shops_have_products check (shop_id is null or kind = 'product'),
  add constraint one_of_each unique nulls not distinct (user_id, kind, term, shop_id);  -- two empty shop_ids count as the same
grant insert (shop_id) on public.watches to authenticated;  -- and never update: another shop is another watch

-- At most 300 each, and 10 shops for each product. The lock stops two requests at once from both squeezing in.
create or replace function public.limit_watches() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if tg_op = 'INSERT' and (select count(*) from public.watches where user_id = new.user_id) >= 300 then
    raise exception 'watchlist full' using errcode = 'PT409';
  end if;
  if new.shop_id is not null and (select count(*) from public.watches where user_id = new.user_id and term = new.term and shop_id <> new.shop_id) >= 10 then
    raise exception 'ten shops' using errcode = 'PT422';
  end if;
  return new;
end $$;
drop trigger limit_watches on public.watches;
create trigger limit_watches before insert or update of term on public.watches for each row execute function public.limit_watches();

-- The same as in 20261230000000_alerts.sql, with each watch's shop as well.
create or replace function public.alert_work(p_after uuid default '00000000-0000-0000-0000-000000000000', p_limit int default 100) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'weekly', u.raw_user_meta_data ->> 'weekly' = 'true', 'settings', to_jsonb(s) - 'user_id',
    'token', p.token, 'turn', coalesce(p.turn, 0), 'seen', coalesce(p.seen, '{}'), 'price_at', p.price_at, 'summary_at', p.summary_at, 'test_at', p.test_at,
    'watches', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'term', w.term, 'label', w.label, 'links', w.links, 'alert', w.alert, 'target', w.target, 'percent', w.percent, 'shop_id', w.shop_id) order by w.id)
      from public.watches w where w.user_id = u.id and w.kind = 'product'), '[]'),
    'unsent', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'detail', e.detail) order by e.made_at)
      from public.emails e where e.user_id = u.id and e.sent_at is null and not e.refused and e.made_at > now() - interval '23 hours'), '[]'))
  from auth.users u left join public.alert_settings s on s.user_id = u.id left join public.alert_people p on p.user_id = u.id
  where u.id > p_after and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    and (p.user_id is not null or exists (select 1 from public.watches w where w.user_id = u.id and w.kind = 'product'))
  order by u.id limit p_limit
$$;
