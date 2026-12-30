-- Can the visitor counts hold anything but totals, or be read by anyone else? Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', who, true), set_config('request.jwt.claims', json_build_object('role', who, 'sub', '00000000-0000-0000-0000-00000000000a')::text, true);
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Australia/Sydney')::date $$;
delete from stats.counts;

select pg_temp.act_as('anon');
select lives_ok($$select count_visit(p_page => '/', p_visit => true)$$, 'a visit starts at home');
select lives_ok($$select count_visit(p_page => '/product/delta-reign-booster-box-english')$$, 'then a product');
select lives_ok($$select count_visit(p_page => '/product/delta-reign-booster-box-english')$$, 'twice');
select lives_ok($$select count_visit(p_shop => 'shop.example.com.au')$$, 'then a shop');
select throws_ok($$select count_visit()$$, '22023', null, 'nothing is not a count');
select throws_ok($$select count_visit(p_page => '/', p_shop => 'shop.example')$$, '22023', null, 'nor are two at once');
select throws_ok($$select count_visit(p_page => '/browse?q=someone')$$, '22023', null, 'search words are refused');
select throws_ok($$select count_visit(p_page => '/product/a/b')$$, '22023', null, 'and addresses the site doesn''t have');
select throws_ok($$select count_visit(p_page => E'/browse\nsomeone')$$, '22023', null, 'even on a second line');
select throws_ok($$select count_visit(p_shop => 'someone@shop.example')$$, '22023', null, 'email addresses are refused');
select throws_ok($$select count_visit(p_shop => 'https://shop.example/cart/123')$$, '22023', null, 'and whole links');
select throws_ok($$select count_visit(p_page => '/product/' || repeat('a', 121))$$, '22023', null, 'and huge names');
select throws_ok('select * from stats.counts', '42501', null, 'visitors cannot read the counts');
select throws_ok('select * from stats.by_day', '42501', null, 'or the summaries');
select throws_ok('select stats.add(''page'', ''x'')', '42501', null, 'or skip the checks');
select throws_ok('delete from stats.counts', '42501', null, 'or clear them');

select pg_temp.act_as('authenticated');
select throws_ok($$select count_visit(p_page => '/')$$, '42501', null, 'a login can''t send a count, so none can carry one');
select throws_ok('select * from stats.counts', '42501', null, 'people with accounts cannot read them');
select throws_ok('select * from stats.accounts()', '42501', null, 'or how many accounts there are');

reset role;
select results_eq('select what, name, total from stats.counts order by what, name', $$values ('page', '/', 1), ('page', '/product/delta-reign-booster-box-english', 2), ('shop', 'shop.example.com.au', 1), ('visit', '', 1)$$, 'only totals are kept');
select columns_are('stats', 'counts', array['day', 'what', 'name', 'total'], 'with no room for anything about a person');
select is((select max(day) from stats.counts), pg_temp.today(), 'by the day in Sydney');

insert into auth.users (id, email, created_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', '2020-01-01 12:59:00+00', now()), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', '2020-01-01 13:01:00+00', now()), ('00000000-0000-0000-0000-00000000000c', 'c@example.com', '2020-01-01 13:01:00+00', null);
insert into stats.counts values (pg_temp.today() - 6, 'shop', 'shop.example.com.au', 10), (pg_temp.today() - 7, 'shop', 'shop.example.com.au', 100), (pg_temp.today() - 30, 'shop', 'shop.example.com.au', 1000), (pg_temp.today() - 6, 'shop', 'b.example', 500);
select results_eq($$select day, total from stats.accounts() where day < '2020-02-01' order by day$$, $$values ('2020-01-01'::date, 1::bigint), ('2020-01-02'::date, 1::bigint)$$, 'accounts are counted by the day in Sydney, once confirmed');
select results_eq('select * from stats.shops', $$values ('b.example', 500::bigint, 500::bigint, 500::bigint), ('shop.example.com.au', 11::bigint, 111::bigint, 1111::bigint)$$, 'clicks to each shop: 7 days, 30 days and all');
select results_eq('select visits, pages_opened, clicks_to_shops from stats.by_day where day = pg_temp.today()', $$values (1::numeric, 3::numeric, 1::numeric)$$, 'today at a glance');
select is((select sum(clicks_to_shops) from stats.by_month), 1611::numeric, 'months add up');
select ok((select sum(accounts_made) >= 2 from stats.by_month), 'with accounts');

-- someone calling it with made-up names
insert into stats.counts select pg_temp.today(), 'page', '/product/made-up-' || n, 1 from generate_series(1, 20000) n;
select pg_temp.act_as('anon');
select count_visit(p_page => '/product/one-too-many'), count_visit(p_page => '/product/another'), count_visit(p_page => '/');
reset role;
select results_eq($$select name, total from stats.counts where name in ('other', '/') and what = 'page' and day = pg_temp.today() order by name$$, $$values ('/', 2), ('other', 2)$$, 'past the limit new names share a row, and known ones still count');
select is((select count(*)::int from stats.counts where name in ('/product/one-too-many', '/product/another')), 0, 'and aren''t kept');

select * from finish();
rollback;
