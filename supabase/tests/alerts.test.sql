-- Alerts: can anyone reach what isn't theirs, and does the sender's part hold together? Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', now(), '{}'), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', now(), '{"weekly": true}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.com', null, '{}');
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' when who = 'sender' then 'service_role' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who in ('', 'sender') then '{}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who)::text end, true);
$$;
create function pg_temp.work(who text) returns jsonb language sql as $$
  select w from public.alert_work(p_limit => 100000) w where w ->> 'id' = '00000000-0000-0000-0000-00000000000' || who;
$$;
create function pg_temp.record(who text, turn int, emails jsonb default '[]', hits bigint[] default '{}', tested boolean default false) returns uuid language sql as $$
  select public.record_alerts(('00000000-0000-0000-0000-00000000000' || who)::uuid, turn, '{"1": {"price": 5}}', emails, hits, p_tested => tested);
$$;

-- an item's own alert
select pg_temp.act_as('a');
select lives_ok($$insert into watches (kind, term, label, alert, target) values ('product', 'x', 'X', 'target', 20)$$, 'A can ask about a price');
select throws_ok($$insert into watches (kind, term, label, alert) values ('product', 'y', 'Y', 'target')$$, '23514', null, 'but not without saying which price');
select throws_ok($$insert into watches (kind, term, label, alert) values ('product', 'y', 'Y', 'percent')$$, '23514', null, 'nor a percentage without a number');
select throws_ok($$insert into watches (kind, term, label, alert, percent) values ('product', 'y', 'Y', 'percent', 0)$$, '23514', null, 'nor every tiny change');
select throws_ok($$insert into watches (kind, term, label, alert) values ('search', 'y', 'Y', 'any')$$, '23514', null, 'nor on a search');
select throws_ok($$update watches set hit_at = now()$$, '42501', null, 'A cannot pretend it was sent');

-- general settings
select lives_ok($$insert into alert_settings (rises) values (true) on conflict (user_id) do update set rises = excluded.rises$$, 'A can save settings');
select lives_ok($$insert into alert_settings (summary) values ('daily') on conflict (user_id) do update set summary = excluded.summary$$, 'and change them');
select results_eq($$select drops, rises, summary, frequency from alert_settings$$, $$values (true, true, 'daily', 'daily')$$, 'without losing the rest');
select throws_ok($$insert into alert_settings (user_id, rises) values ('00000000-0000-0000-0000-00000000000b', true)$$, '42501', null, 'A cannot make settings for B');
select throws_ok($$update alert_settings set percent = 0$$, '23514', null, 'no alerts for a 0% change');
select throws_ok($$update alert_settings set user_id = '00000000-0000-0000-0000-00000000000b'$$, '42501', null, 'A cannot hand settings to B');

select pg_temp.act_as('b');
select is((select count(*)::int from alert_settings), 0, 'B cannot see A''s settings');
with t as (update alert_settings set email_on = false returning 1) select is((select count(*)::int from t), 0, 'or change them');
insert into watches (kind, term, label) values ('product', 'x', 'X');

-- the sender's tools are out of reach
select throws_ok('select * from alert_people', '42501', null, 'nobody can read unsubscribe codes');
select throws_ok('select * from alert_work()', '42501', null, 'or everyone''s email addresses');
select throws_ok($$select record_alerts('00000000-0000-0000-0000-00000000000a', 0, '{}')$$, '42501', null, 'or make emails');
select throws_ok($$insert into emails (id, user_id, kind, detail) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'alert', '{}')$$, '42501', null, 'even their own');
select pg_temp.act_as('');
select throws_ok('select * from alert_settings', '42501', null, 'visitors cannot read settings');
select throws_ok('select * from emails', '42501', null, 'or emails');
select throws_ok('select * from alert_people', '42501', null, 'or codes');
select throws_ok('select * from alert_work()', '42501', null, 'or addresses');
select throws_ok($$select record_alerts('00000000-0000-0000-0000-00000000000a', 0, '{}')$$, '42501', null, 'or make emails');
select throws_ok('select ask_for_test_email()', '42501', null, 'or ask for a test');

-- one turn of the sender
reset role;
insert into watches (user_id, kind, term, label) values ('00000000-0000-0000-0000-00000000000c', 'product', 'x', 'X');
select pg_temp.act_as('sender');
select is(pg_temp.work('c'), null, 'an unconfirmed address is never emailed');
select is(pg_temp.work('b') ->> 'weekly', 'true', 'the tick box from signing up is passed on');
select is(pg_temp.work('a') #>> '{watches,0,alert}', 'target', 'and each item''s alert');
select isnt(pg_temp.record('a', 0, '[{"id": "00000000-0000-0000-0000-0000000000e1", "kind": "alert", "detail": {"items": []}}]', array(select (pg_temp.work('a') #>> '{watches,0,id}')::bigint)), null, 'a turn is saved');
select is(pg_temp.record('a', 0, '[{"id": "00000000-0000-0000-0000-0000000000e2", "kind": "alert", "detail": {"items": []}}]'), null, 'a second run with the same turn is turned away');
select is(jsonb_array_length(pg_temp.work('a') -> 'unsent'), 1, 'so there is one email to send');
select is(pg_temp.work('a') #>> '{watches,0,alert}', null, 'and the target alert is used up');
update public.emails set sent_at = now() where id = '00000000-0000-0000-0000-0000000000e1';
select is(jsonb_array_length(pg_temp.work('a') -> 'unsent'), 0, 'once sent, it isn''t sent again');

select pg_temp.act_as('a');
select isnt((select hit_at from watches), null, 'A can see when it was sent');
update watches set alert = 'target', target = 15;
select is((select hit_at from watches), null, 'saving it again starts it afresh');
select is((select count(*)::int from emails), 1, 'A can read the email');
select pg_temp.act_as('b');
select is((select count(*)::int from emails), 0, 'B cannot');

-- test emails
select lives_ok('select ask_for_test_email()', 'B can ask for a test');
select pg_temp.act_as('sender');
select pg_temp.record('b', 0, '[{"id": "00000000-0000-0000-0000-0000000000e3", "kind": "test", "detail": {}}]', tested => true);
select pg_temp.act_as('b');
select throws_ok('select ask_for_test_email()', 'PT429', 'one an hour', 'but only one an hour');

-- unsubscribing without logging in
reset role;
select set_config('test.code', (select token::text from alert_people where user_id = '00000000-0000-0000-0000-00000000000b'), true);
select pg_temp.act_as('');
select is(unsubscribe(gen_random_uuid()), false, 'a made-up code does nothing');
select is(unsubscribe(current_setting('test.code')::uuid), true, 'the code from B''s email works');
reset role;
select results_eq($$select user_id::text, email_on, summary from alert_settings where user_id::text like '00000000-0000-0000-0000-%' order by 1$$,
  $$values ('00000000-0000-0000-0000-00000000000a', true, 'daily'), ('00000000-0000-0000-0000-00000000000b', false, 'weekly')$$, 'and only for B, whose other choices are kept');

delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from emails where user_id = '00000000-0000-0000-0000-00000000000a'), 0, 'deleting an account removes its emails');
select is((select count(*)::int from alert_people where user_id = '00000000-0000-0000-0000-00000000000a'), 0, 'and its code');
select * from finish();
rollback;
