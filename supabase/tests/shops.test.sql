-- Watching a product at one shop: whose it is, how many, and what can't be saved. Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', now()), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', now());
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' when who = 'sender' then 'service_role' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who in ('', 'sender') then '{}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who)::text end, true);
$$;

select pg_temp.act_as('a');
select lives_ok($$insert into watches (kind, term, label) values ('product', 'x', 'X')$$, 'A can watch every shop');
select lives_ok($$insert into watches (kind, term, label, shop_id, alert, target) values ('product', 'x', 'X', 'shop-a', 'target', 20)$$, 'and one of them as well, with its own alert');
select lives_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-b')$$, 'and another');
select throws_ok($$insert into watches (kind, term, label) values ('product', 'x', 'X')$$, '23505', null, 'but not every shop twice');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-a')$$, '23505', null, 'or the same shop twice');
insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-a') on conflict (user_id, kind, term, shop_id) do nothing;
insert into watches (kind, term, label) values ('product', 'x', 'X') on conflict (user_id, kind, term, shop_id) do nothing;
select is((select count(*)::int from watches), 3, 'and saving again the way the site does changes nothing');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('search', 'q=tin', 'Tin', 'shop-a')$$, '23514', null, 'a search can''t have a shop');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'y', 'Y', '')$$, '23514', null, 'nor can a shop be blank');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'y', 'Y', 'Shop <b>')$$, '23514', null, 'or anything but a shop''s id');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'y', 'Y', repeat('a', 61))$$, '23514', null, 'or a long one');
select throws_ok($$update watches set shop_id = null where shop_id = 'shop-a'$$, '42501', null, 'a watch can''t change shops');
select throws_ok($$insert into watches (user_id, kind, term, label, shop_id) values ('00000000-0000-0000-0000-00000000000b', 'product', 'x', 'X', 'shop-a')$$, '42501', null, 'A cannot add a shop to B''s list');

select pg_temp.act_as('b');
select is((select count(*)::int from watches), 0, 'B cannot see which shops A watches');
select lives_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-a')$$, 'B can watch the same shop, without watching every shop');
with t as (update watches set label = 'hacked', alert = 'any' where shop_id = 'shop-a' returning 1) select is((select count(*)::int from t), 1, 'B''s change only touches B''s row');
with t as (delete from watches where shop_id is not null returning 1) select is((select count(*)::int from t), 1, 'B''s delete only removes B''s row');

select pg_temp.act_as('');
select throws_ok('select shop_id from watches', '42501', null, 'visitors cannot read shops from watchlists');
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-a')$$, '42501', null, 'or add them');

select pg_temp.act_as('a');
select results_eq($$select shop_id, label, alert from watches order by shop_id nulls first$$, $$values (null, 'X', null), ('shop-a', 'X', 'target'), ('shop-b', 'X', null)$$, 'A''s rows are untouched');
delete from watches where shop_id is null;
select is((select count(*)::int from watches), 2, 'A can stop watching every shop and keep the two');

-- ten shops for each product
insert into watches (kind, term, label, shop_id) select 'product', 'x', 'X', 'more-' || n from generate_series(1, 8) n;
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-c')$$, 'PT422', 'ten shops', 'ten shops for a product, and no more');
select lives_ok($$insert into watches (kind, term, label) values ('product', 'x', 'X')$$, 'every shop isn''t one of the ten');
select lives_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'x', 'X', 'shop-a') on conflict (user_id, kind, term, shop_id) do nothing$$, 'and saving one of the ten again is fine');
select lives_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'y', 'Y', 'shop-c')$$, 'another product has its own ten');
select throws_ok($$update watches set term = 'x' where term = 'y'$$, 'PT422', 'ten shops', 'and moving a watch can''t get around it');

select pg_temp.act_as('b');
insert into watches (kind, term, label, shop_id) select 'product', 'n' || n / 10, 'N', 'shop-' || n % 10 from generate_series(0, 299) n;
select throws_ok($$insert into watches (kind, term, label, shop_id) values ('product', 'one more', 'N', 'shop-a')$$, 'PT409', 'watchlist full', 'each shop counts towards the 300');

select pg_temp.act_as('sender');
select is((select jsonb_path_query_array(w, '$.watches[*].shop_id') from alert_work(p_limit => 100000) w where w ->> 'id' = '00000000-0000-0000-0000-00000000000a') @> '[null, "shop-a", "shop-b"]', true, 'the sender is told which shop each watch is for');
select is((select count(*)::int from pg_constraint where conrelid = 'public.watches'::regclass and contype = 'u'), 1, 'and only the new rule about doubles is left');
select * from finish();
rollback;
