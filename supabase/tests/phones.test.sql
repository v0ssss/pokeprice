-- Phone notifications: whose phone is whose, where one can be, and which way each alert still has to go. Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(54);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', now()), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', now());
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' when who = 'sender' then 'service_role' when who = 'owner' then 'postgres' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who in ('', 'sender', 'owner') then '{}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who,
      'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text end, true);
$$;
create function pg_temp.save(endpoint text, name text default 'iPhone', p256dh text default 'B' || repeat('x', 86), auth text default repeat('y', 22)) returns uuid language sql as $$
  select public.save_phone(endpoint, p256dh, auth, name);
$$;
create function pg_temp.work(who text) returns jsonb language sql as $$
  select w from public.alert_work(p_limit => 100000) w where w ->> 'id' = '00000000-0000-0000-0000-00000000000' || who;
$$;
create function pg_temp.of(who text) returns bigint language sql as $$ select count(*) from public.phones where user_id::text = '00000000-0000-0000-0000-00000000000' || who $$;

-- turning them on
select pg_temp.act_as('a');
select isnt(pg_temp.save('https://web.push.apple.com/one'), null, 'A can turn them on');
select results_eq('select endpoint, name from phones', $$values ('https://web.push.apple.com/one'::text, 'iPhone'::text)$$, 'and see it in their list');
select isnt(pg_temp.save('https://web.push.apple.com/one', 'iPhone again'), null, 'turning them on twice is fine');
select results_eq('select name from phones', $$values ('iPhone again'::text)$$, 'and it’s still one phone');
select throws_ok('select p256dh from phones', '42501', null, 'the keys can’t be read back');
select throws_ok('select user_id from phones', '42501', null, 'nor who it belongs to');
select throws_ok($$insert into phones (user_id, endpoint, p256dh, auth, name) values ('00000000-0000-0000-0000-00000000000a', 'https://web.push.apple.com/two', 'B' || repeat('x', 86), repeat('y', 22), 'x')$$, '42501', null, 'there is no way in except save_phone()');
select throws_ok($$update phones set endpoint = 'https://web.push.apple.com/two'$$, '42501', null, 'and no changing one');

-- where one can be: only the services browsers use
select lives_ok(format('select pg_temp.save(%L)', url), url) from unnest(array['https://fcm.googleapis.com/fcm/send/a:b-c_d', 'https://jmt17.google.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://wns2-sg2p.notify.windows.com/w/?token=a%2bb']) url;
select throws_ok(format('select pg_temp.save(%L)', url), '23514', null, 'not ' || left(url, 60)) from unnest(array['https://example.com/a', 'http://fcm.googleapis.com/a', 'https://fcm.googleapis.com.example.com/a', 'https://fcm.googleapis.com@example.com/a',
  'https://fcm.googleapis.com:8443/a', 'https://fcm.googleapis.com', 'https://127.0.0.1/a', 'https://notify.windows.com/a', 'https://a.b.push.apple.com/a', E'https://web.push.apple.com/a\nb', 'https://web.push.apple.com/' || repeat('a', 1000)]) url;
select throws_ok($$select pg_temp.save('https://web.push.apple.com/k', p256dh => 'short')$$, '23514', null, 'a key has to be a key');
select throws_ok($$select pg_temp.save('https://web.push.apple.com/k', auth => repeat('!', 22))$$, '23514', null, 'so does the other one');
select throws_ok($$select pg_temp.save('https://web.push.apple.com/k', repeat('n', 61))$$, '23514', null, 'no huge names');
select throws_ok($$select pg_temp.save('https://web.push.apple.com/k', '')$$, '23514', null, 'and no empty ones');

-- two people
select pg_temp.act_as('b');
select is((select count(*)::int from phones), 0, 'B cannot see A''s phones');
with t as (delete from phones returning 1) select is((select count(*)::int from t), 0, 'or remove them');
select isnt(pg_temp.save('https://web.push.apple.com/b'), null, 'B has one too');
select pg_temp.act_as('a');
with t as (delete from phones where endpoint = 'https://web.push.apple.com/b' returning 1) select is((select count(*)::int from t), 0, 'which A cannot remove');
select is((select count(*)::int from phones), 5, 'or see');
select pg_temp.act_as('b');
select isnt(pg_temp.save('https://web.push.apple.com/one'), null, 'B logs in on A''s old phone and turns them on');
select pg_temp.act_as('owner');
select is(pg_temp.of('a') || ' ' || pg_temp.of('b'), '4 2', 'so it''s B''s now, and A''s alerts don''t go there');
select pg_temp.act_as('');
select throws_ok('select endpoint from phones', '42501', null, 'visitors cannot read phones');
select throws_ok('delete from phones', '42501', null, 'or remove them');
select throws_ok($$select public.save_phone('https://web.push.apple.com/v', 'B' || repeat('x', 86), repeat('y', 22), 'x')$$, '42501', null, 'or add one');

-- the newest 10
select pg_temp.act_as('owner');
update phones set made_at = now() - interval '1 day' where user_id::text like '%-00000000000a';
select pg_temp.act_as('a');
select is((select count(pg_temp.save('https://web.push.apple.com/n' || n)) from generate_series(1, 9) n), 9::bigint, 'A turns on nine more');
select is((select count(*)::int from phones), 10, 'and keeps ten');
select is((select count(*)::int from phones where endpoint like '%/n_'), 9, 'the newest ones');
select pg_temp.act_as('owner');
select is(pg_temp.of('b'), 2::bigint, 'B''s are as they were');

-- which way each alert goes
select pg_temp.act_as('b');
insert into watches (kind, term, label) values ('product', 'English|Tin|X', 'X Tin');
select pg_temp.act_as('sender');
select is(jsonb_array_length(pg_temp.work('b') -> 'phones'), 2, 'the sender gets B''s phones');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.work('b') -> 'phones' -> 0) k), array['auth', 'endpoint', 'id', 'p256dh'], 'with what it needs to reach them');
select isnt(public.record_alerts('00000000-0000-0000-0000-00000000000b', 0, '{}', '[{"id": "00000000-0000-0000-0000-0000000000f1", "kind": "alert", "detail": {}, "by_email": true, "by_phone": true},
  {"id": "00000000-0000-0000-0000-0000000000f2", "kind": "alert", "detail": {}, "by_email": false, "by_phone": true}, {"id": "00000000-0000-0000-0000-0000000000f3", "kind": "summary", "detail": {}}]'), null, 'alerts are saved with the way they go');
create function pg_temp.waiting() returns text language sql as $$
  select string_agg(right(e ->> 'id', 2) || case when (e ->> 'by_email')::boolean then ' email' else '' end || case when (e ->> 'by_phone')::boolean then ' phone' else '' end, ', ' order by e ->> 'id') from jsonb_array_elements(pg_temp.work('b') -> 'unsent') e;
$$;
select is(pg_temp.waiting(), 'f1 email phone, f2 phone, f3 email', 'an old sender that doesn''t say means email');
update emails set phoned_at = now() where id::text like '%f1';
select is(pg_temp.waiting(), 'f1 email, f2 phone, f3 email', 'the phone is done, and the email still has to go');
update emails set sent_at = now() where id::text like '%f1';
update emails set refused = true where id::text like '%f3';
select is(pg_temp.waiting(), 'f2 phone', 'done both ways, and a refused email isn''t tried again');
with t as (delete from phones where endpoint like '%/b' returning 1) select is((select count(*)::int from t), 1, 'the sender can forget a phone');

-- leaving
select pg_temp.act_as('b');
select is((select count(*)::int from emails), 3, 'B can read what was sent');
with t as (delete from phones returning 1) select is((select count(*)::int from t), 1, 'and can turn theirs off');
select isnt(pg_temp.save('https://web.push.apple.com/last'), null, 'then on again');
select lives_ok('select delete_my_account()', 'B deletes the account');
select pg_temp.act_as('owner');
select is((select count(*)::int from phones where endpoint like '%/last'), 0, 'and the phone goes with it');
select is(pg_temp.of('a'), 10::bigint, 'A''s stay');
select * from finish();
rollback;
