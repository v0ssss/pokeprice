-- Counting pre-orders towards a target price: who can choose it, and what the sender is told. Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', now()), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', now());
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' when who = 'sender' then 'service_role' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who in ('', 'sender') then '{}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who)::text end, true);
$$;

select pg_temp.act_as('a');
select lives_ok($$insert into watches (kind, term, label) values ('product', 'x', 'X')$$, 'A can watch a product as before');
select is((select count_preorders from watches), false, 'and pre-orders don''t count unless they say so');
select lives_ok($$insert into watches (kind, term, label, shop_id, alert, target, count_preorders) values ('product', 'x', 'X', 'shop-a', 'target', 20, true)$$, 'A can count them from the start, at one shop');
select lives_ok($$update watches set alert = 'target', target = 30, count_preorders = true where shop_id is null$$, 'or choose it later');
select throws_ok($$insert into watches (kind, term, label, count_preorders) values ('search', 'q=tin', 'Tin', true)$$, '23514', null, 'a search has no target, so it can''t');
select throws_ok($$update watches set count_preorders = null$$, '23502', null, 'it''s yes or no');

select pg_temp.act_as('b');
insert into watches (kind, term, label) values ('product', 'x', 'X');
with t as (update watches set count_preorders = true returning 1) select is((select count(*)::int from t), 1, 'B''s change only touches B''s row');

select pg_temp.act_as('');
select throws_ok('select count_preorders from watches', '42501', null, 'visitors cannot read it');
select throws_ok('update watches set count_preorders = false', '42501', null, 'or change it');

select pg_temp.act_as('sender');
select is((select jsonb_agg(x ->> 'count_preorders') from alert_work(p_limit => 100000) w, jsonb_array_elements(w -> 'watches') x where w ->> 'id' = '00000000-0000-0000-0000-00000000000a'), '["true", "true"]', 'the sender is told');
select isnt(record_alerts('00000000-0000-0000-0000-00000000000a', 0, '{}', p_hits => (select array_agg((x ->> 'id')::bigint) from alert_work(p_limit => 100000) w, jsonb_array_elements(w -> 'watches') x where w ->> 'id' = '00000000-0000-0000-0000-00000000000a')), null, 'a target that was met switches off');
select pg_temp.act_as('a');
select results_eq('select alert, count_preorders from watches order by id', $$values (null::text, true), (null, true)$$, 'and the choice is still ticked when they set the next one');
select * from finish();
rollback;
