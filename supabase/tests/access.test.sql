-- Can anyone reach a list that isn't theirs? Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'), ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
create function pg_temp.act_as(who text, signed_in_ago int default 0, how text default 'password') returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who = '' then '{"role":"anon"}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who,
      'amr', json_build_array(json_build_object('method', how, 'timestamp', extract(epoch from now())::bigint - signed_in_ago)))::text end, true);
$$;

select pg_temp.act_as('a');
select lives_ok($$insert into watches (kind, term, label, target) values ('product', 'English|Tin|X', 'X Tin', 20)$$, 'A can watch something');
select throws_ok($$insert into watches (kind, term, label) values ('product', 'English|Tin|X', 'X Tin')$$, '23505', null, 'but not the same thing twice');
select throws_ok($$insert into watches (user_id, kind, term, label) values ('00000000-0000-0000-0000-00000000000b', 'product', 'y', 'Y')$$, '42501', null, 'A cannot add to B''s list');
select throws_ok($$insert into watches (kind, term, label) values ('card', 'y', 'Y')$$, '23514', null, 'only products, searches and releases');
select throws_ok($$insert into watches (kind, term, label, target) values ('product', 'y', 'Y', -1)$$, '23514', null, 'no negative targets');
select throws_ok($$insert into watches (kind, term, label) values ('product', repeat('y', 501), 'Y')$$, '23514', null, 'no huge ids');
select throws_ok($$insert into watches (kind, term, label, links) values ('product', 'y', 'Y', array['1','2','3','4','5','6'])$$, '23514', null, 'at most five links');
select throws_ok($$insert into watches (kind, term, label, links) values ('product', 'y', 'Y', array[repeat('y', 3001)])$$, '23514', null, 'no huge links');

select pg_temp.act_as('b');
select is((select count(*)::int from watches), 0, 'B cannot see A''s list');
select lives_ok($$insert into watches (kind, term, label) values ('product', 'English|Tin|X', 'X Tin')$$, 'B can watch the same product');
with t as (update watches set label = 'hacked' where term = 'English|Tin|X' returning 1) select is((select count(*)::int from t), 1, 'B''s change only touches B''s row');
select throws_ok($$update watches set user_id = '00000000-0000-0000-0000-00000000000a'$$, '42501', null, 'B cannot give a row to A');
with t as (delete from watches returning 1) select is((select count(*)::int from t), 1, 'B''s delete only removes B''s row');

select pg_temp.act_as('a');
select results_eq($$select label, target from watches$$, $$values ('X Tin'::text, 20::numeric(10,2))$$, 'A''s row is untouched');

select pg_temp.act_as('');
select throws_ok('select * from watches', '42501', null, 'visitors cannot read watchlists');
select throws_ok($$insert into watches (kind, term, label) values ('product', 'y', 'Y')$$, '42501', null, 'visitors cannot write to them');
select throws_ok('delete from watches', '42501', null, 'visitors cannot delete from them');
select throws_ok('select delete_my_account()', '42501', null, 'visitors cannot call the delete function');
select throws_ok('select * from auth.users', '42501', null, 'visitors cannot read logins');

select pg_temp.act_as('b');
select throws_ok('select * from auth.users', '42501', null, 'neither can people with an account');
insert into watches (kind, term, label) select 'product', 'n' || n, 'N' from generate_series(1, 300) n;
select throws_ok($$insert into watches (kind, term, label) values ('product', 'one more', 'N')$$, 'PT409', 'watchlist full', 'the list stops at 300');

select pg_temp.act_as('b', 600);
select throws_ok('select delete_my_account()', 'PT403', 'log in again first', 'an old login cannot delete the account');
select pg_temp.act_as('b', 600, 'otp');
select throws_ok('select delete_my_account()', 'PT403', 'log in again first', 'nor can one from an old emailed link');
select pg_temp.act_as('b', 10, 'token_refresh');
select throws_ok('select delete_my_account()', 'PT403', 'log in again first', 'nor can anything that isn''t a password or a link');
select pg_temp.act_as('b', 10);
select lives_ok('select delete_my_account()', 'a fresh one can');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'c@example.com');
select pg_temp.act_as('c', 10, 'otp');
select lives_ok('select delete_my_account()', 'so can someone who just opened an emailed link');
reset role;
select is((select count(*)::int from auth.users where email = 'c@example.com'), 0, 'and then their login is gone');
select is((select count(*)::int from auth.users where email like '_@example.com'), 1, 'only B''s login is gone');
select is((select array_agg(user_id::text) from watches where user_id::text in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')), array['00000000-0000-0000-0000-00000000000a'], 'and only B''s list');
select is((select count(*)::int from pg_tables t where schemaname = 'public' and not exists (select 1 from pg_class c where c.oid = format('%I.%I', t.schemaname, t.tablename)::regclass and c.relrowsecurity)), 0, 'every public table has access rules on');
select * from finish();
rollback;
