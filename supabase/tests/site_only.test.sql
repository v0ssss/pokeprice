-- Can anything but the site add to the counts or send a report? Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create function pg_temp.act_as(who text, headers json default null) returns void language sql as $$
  select set_config('role', who, true), set_config('request.jwt.claims', json_build_object('role', who)::text, true), set_config('request.headers', coalesce(headers::text, ''), true);
$$;
create temp table made (n int, key text);
grant select on made to anon;
delete from stats.keys; delete from stats.counts; delete from reports;

select pg_temp.act_as('anon');
select lives_ok($$select count_visit(p_page => '/')$$, 'before there are any keys, counts go through as they did');
select lives_ok($$select report_match('X', 'https://shop.example/1', 'product')$$, 'and so do reports');
select throws_ok('select stats.new_key()', '42501', null, 'a visitor can''t make a key');
select throws_ok('select stats.from_site()', '42501', null, 'or skip the question');
select throws_ok('select * from stats.keys', '42501', null, 'or read the fingerprints');
select throws_ok('delete from stats.keys', '42501', null, 'or clear them');
select pg_temp.act_as('authenticated');
select throws_ok('select stats.new_key()', '42501', null, 'nor can someone with an account');
select throws_ok('select * from stats.keys', '42501', null, 'or read them');

reset role;
insert into made select 1, stats.new_key();
select matches((select key from made where n = 1), '^[0-9a-f]{64}$', 'a key is long and made by chance');
select is((select count(*)::int from stats.keys), 1, 'one is kept');
select ok(not exists(select from stats.keys, made where fingerprint = key), 'as a fingerprint, never the key');
select pg_temp.act_as('anon', '{"user-agent": "x"}');
select lives_ok($$select count_visit(p_page => '/')$$, 'nothing is lost until the site has sent it');
select pg_temp.act_as('anon', '{"x-worker-key": "wrong"}');
select lives_ok($$select count_visit(p_page => '/')$$, 'even if it was copied wrong');
reset role;
select is((select used from stats.keys), false, 'which shows as not used');

select pg_temp.act_as('anon', (select json_build_object('x-worker-key', key) from made where n = 1));
select lives_ok($$select count_visit(p_page => '/')$$, 'the site sends it');
select lives_ok($$select report_match('X', 'https://shop.example/2', 'product')$$, 'with reports too');
reset role;
select is((select used from stats.keys), true, 'and from then on it''s needed');
select pg_temp.act_as('anon');
select throws_ok($$select count_visit(p_page => '/')$$, '42501', 'only the site can do this', 'no headers');
select throws_ok($$select report_match('X', 'https://shop.example/3', 'product')$$, '42501', 'only the site can do this', 'no report either');
select pg_temp.act_as('anon', '{"x-worker-key": "wrong"}');
select throws_ok($$select count_visit(p_page => '/')$$, '42501', 'only the site can do this', 'the wrong key');
select pg_temp.act_as('anon', '{"x-worker-key": null}');
select throws_ok($$select count_visit(p_page => '/')$$, '42501', 'only the site can do this', 'an empty one');
reset role;
select pg_temp.act_as('anon', (select json_build_object('x-worker-key', fingerprint) from stats.keys));
select throws_ok($$select count_visit(p_page => '/')$$, '42501', 'only the site can do this', 'or the fingerprint');

reset role;
insert into made select 2, stats.new_key();
select is((select count(*)::int from stats.keys), 2, 'a new key doesn''t stop the old one');
select pg_temp.act_as('anon', (select json_build_object('x-worker-key', key) from made where n = 1));
select lives_ok($$select count_visit(p_page => '/')$$, 'which still works');
reset role;
select pg_temp.act_as('anon', (select json_build_object('x-worker-key', key) from made where n = 2));
select lives_ok($$select count_visit(p_page => '/')$$, 'until the site sends the new one');
select pg_temp.act_as('anon', (select json_build_object('x-worker-key', key) from made where n = 1));
select throws_ok($$select count_visit(p_page => '/')$$, '42501', 'only the site can do this', 'then the old one is finished');
reset role;
insert into made select 3, stats.new_key();
insert into made select 4, stats.new_key();
select is((select count(*)::int from stats.keys), 2, 'one that was never used makes way for the next');
select is((select total from stats.counts where what = 'page' and name = '/'), 6, 'only the counts that were let in are there');
select is((select count(*)::int from reports), 2, 'and the reports');
select columns_are('stats', 'keys', array['fingerprint', 'made_at', 'used'], 'with no room for the key itself');

select * from finish();
rollback;
