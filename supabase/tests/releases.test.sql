-- Asking to hear when a release's pre-orders open: whose it is, what can't be saved, and what the sender is told. Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', now()), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', now());
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' when who = 'sender' then 'service_role' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who in ('', 'sender') then '{}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who)::text end, true);
$$;

select pg_temp.act_as('a');
select lives_ok($$insert into watches (kind, term, label) values ('release', 'Flowing Fists', 'Flowing Fists')$$, 'A can ask about a release');
select throws_ok($$insert into watches (kind, term, label) values ('release', 'Flowing Fists', 'Flowing Fists')$$, '23505', null, 'but not twice');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('release', 'x', 'X', 'shop-a')$$, '23514', null, 'a release is about every shop');
select throws_ok($$insert into watches (kind, term, label, alert, target) values ('release', 'x', 'X', 'target', 20)$$, '23514', null, 'it has no price to reach');
select throws_ok($$insert into watches (kind, term, label, count_preorders) values ('release', 'x', 'X', true)$$, '23514', null, 'or pre-orders to count');
select throws_ok($$insert into watches (user_id, kind, term, label) values ('00000000-0000-0000-0000-00000000000b', 'release', 'x', 'X')$$, '42501', null, 'A cannot ask for B');
select throws_ok($$insert into watches (kind, term, label) values ('card', 'x', 'X')$$, '23514', null, 'and nothing else can be watched');

select pg_temp.act_as('b');
select is((select count(*)::int from watches), 0, 'B cannot see what A asked about');
select lives_ok($$insert into watches (kind, term, label) values ('release', 'Flowing Fists', 'Flowing Fists')$$, 'B can ask about the same one');
with t as (update watches set label = 'hacked' where kind = 'release' returning 1) select is((select count(*)::int from t), 1, 'B''s change only touches B''s row');
with t as (delete from watches where kind = 'release' returning 1) select is((select count(*)::int from t), 1, 'B''s delete only removes B''s row');
insert into watches (kind, term, label) select 'product', 'n' || n, 'N' from generate_series(1, 300) n;
select throws_ok($$insert into watches (kind, term, label) values ('release', 'x', 'X')$$, 'PT409', 'watchlist full', 'a release counts towards the 300');

select pg_temp.act_as('');
select throws_ok('select term from watches', '42501', null, 'visitors cannot read them');
select throws_ok($$insert into watches (kind, term, label) values ('release', 'x', 'X')$$, '42501', null, 'or add them');

select pg_temp.act_as('sender');
create temp view of_a as select x from public.alert_work(p_limit => 100000) w, jsonb_array_elements(w -> 'watches') x where w ->> 'id' = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from of_a), 1, 'someone with nothing but a release is looked after');
select is((select jsonb_build_array(x ->> 'kind', x ->> 'term') from of_a), '["release", "Flowing Fists"]', 'and the sender is told what it is');
select is((select (x ->> 'since')::bigint from of_a), extract(epoch from now())::bigint, 'and when they asked');
select pg_temp.act_as('a');
insert into watches (kind, term, label) values ('product', 'y', 'Y'), ('search', 'q=tin', 'Tin');
select pg_temp.act_as('sender');
select is((select jsonb_agg(x ->> 'kind' order by x ->> 'kind') from of_a), '["product", "release"]', 'products come along as before, and searches still don''t');
select isnt(record_alerts('00000000-0000-0000-0000-00000000000a', 0, (select jsonb_build_object(x ->> 'id', '{"open": ["Booster Box"]}'::jsonb) from of_a where x ->> 'kind' = 'release')), null, 'what it saw is saved');
select is((select w -> 'seen' -> (select x ->> 'id' from of_a where x ->> 'kind' = 'release') -> 'open' from public.alert_work(p_limit => 100000) w where w ->> 'id' = '00000000-0000-0000-0000-00000000000a'), '["Booster Box"]', 'and comes back next time');
select * from finish();
rollback;
