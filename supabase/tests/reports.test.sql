-- Can the reports of wrong matches be read by anyone else, say who sent them, or fill the database? Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', who, true), set_config('request.jwt.claims', json_build_object('role', who, 'sub', '00000000-0000-0000-0000-00000000000a')::text, true);
$$;
delete from reports;

select pg_temp.act_as('anon');
select lives_ok($$select report_match('English|Tin|X', 'https://shop.example/x', 'product', E'  It is the\n mini   tin ')$$, 'a visitor can report a listing');
select lives_ok($$select report_match(p_product => 'English|Tin|X', p_url => 'https://shop.example/x', p_why => 'price')$$, 'without a note');
select lives_ok($$select report_match('English|Tin|X', 'https://shop.example/x', 'product', 'It is the mini tin')$$, 'and the same one again');
select throws_ok($$select report_match('X', 'https://shop.example/x', 'other')$$, '23514', null, '"something else" has to say what');
select throws_ok($$select report_match('X', 'https://shop.example/x', 'other', E' \n ')$$, '23514', null, 'and spaces say nothing');
select throws_ok($$select report_match('X', 'https://shop.example/x', 'rude')$$, '23514', null, 'only our own reasons');
select throws_ok($$select report_match('X', 'javascript:alert(1)', 'product')$$, '23514', null, 'only web addresses');
select throws_ok($$select report_match('X', E'https://shop.example/x\nhttps://bad.example', 'product')$$, '23514', null, 'one of them');
select throws_ok($$select report_match('X', 'https://shop.example/' || repeat('x', 500), 'product')$$, '23514', null, 'no huge ones');
select throws_ok($$select report_match(repeat('x', 501), 'https://shop.example/x', 'product')$$, '23514', null, 'nor huge names');
select throws_ok($$select report_match('X', 'https://shop.example/y', 'product', repeat('x', 301))$$, '23514', null, 'nor huge notes');
select throws_ok($$select report_match(null, 'https://shop.example/y', 'product')$$, '23502', null, 'and nothing left out');
select throws_ok($$select report_match('X', null, 'product')$$, '23502', null, 'not the page either');
select throws_ok('select * from reports', '42501', null, 'visitors cannot read reports');
select throws_ok($$insert into reports (product, url, why) values ('X', 'https://shop.example/z', 'product')$$, '42501', null, 'or skip the limits');
select throws_ok('update reports set note = ''''', '42501', null, 'or change them');
select throws_ok('delete from reports', '42501', null, 'or clear them');

select pg_temp.act_as('authenticated');
select throws_ok($$select report_match('X', 'https://shop.example/x', 'product')$$, '42501', null, 'a login can''t send one, so none can carry one');
select throws_ok('select * from reports', '42501', null, 'people with accounts cannot read them');

reset role;
select results_eq('select product, url, why, note from reports order by id', $$values ('English|Tin|X', 'https://shop.example/x', 'product', 'It is the mini tin'), ('English|Tin|X', 'https://shop.example/x', 'price', '')$$, 'each is kept once, on one line');
select columns_are('reports', array['id', 'made_at', 'product', 'url', 'why', 'note', 'sent_at'], 'with no room for who sent it');

select pg_temp.act_as('anon');
select lives_ok($$select report_match('X', 'https://shop.example/x', 'other', 'Note ' || n) from generate_series(1, 9) n$$, 'many people can report one listing');
reset role;
select is((select count(*)::int from reports), 5, 'but five a day is enough to know');
insert into reports (product, url, why) select 'X', 'https://shop.example/' || n, 'product' from generate_series(1, 194) n;
select pg_temp.act_as('anon');
select lives_ok($$select report_match('X', 'https://other.example/200', 'product')$$, 'the 200th of the day is kept');
select throws_ok($$select report_match('X', 'https://other.example/201', 'product')$$, 'PT429', 'too many today', 'and then it stops');
reset role;
update reports set made_at = now() - interval '25 hours';
select pg_temp.act_as('anon');
select lives_ok($$select report_match('English|Tin|X', 'https://shop.example/x', 'price')$$, 'until the next day');
reset role;
select is((select count(*)::int from reports), 201, 'when the same thing can be said again');

select pg_temp.act_as('service_role');
select lives_ok($$select id, product, url, why, note, sent_at from reports where sent_at is null order by id$$, 'the sender can read them');
select lives_ok('update reports set sent_at = now()', 'say they were sent');
with t as (delete from reports where made_at < now() - interval '1 day' returning 1) select is((select count(*)::int from t), 200, 'and clear old ones');

select * from finish();
rollback;
