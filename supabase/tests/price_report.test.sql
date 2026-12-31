-- The weekly price report by email: who asked and when, whose setting it is, and stopping it without logging in. Run with: npx supabase@3.8.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- A and D ticked nothing when they signed up, B and E ticked the box, and C did too but never confirmed the address
insert into auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', now(), now() - interval '9 days', '{}'), ('00000000-0000-0000-0000-00000000000b', 'b@example.com', now(), now() - interval '8 days', '{"weekly": true, "report": true}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.com', null, now(), '{"weekly": true, "report": true}'), ('00000000-0000-0000-0000-00000000000d', 'd@example.com', now(), now(), '{"weekly": true}'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.com', now(), now() - interval '7 days', '{"weekly": true, "report": true}');
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', case when who = '' then 'anon' when who = 'sender' then 'service_role' when who = 'owner' then 'postgres' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who in ('', 'sender', 'owner') then '{}' else json_build_object('role', 'authenticated', 'sub', '00000000-0000-0000-0000-00000000000' || who)::text end, true);
$$;
create function pg_temp.work(who text) returns jsonb language sql as $$
  select w from public.alert_work(p_limit => 100000) w where w ->> 'id' = '00000000-0000-0000-0000-00000000000' || who;
$$;
create function pg_temp.settings(who text) returns text language sql as $$ -- on or off, the summary, the report, and how many days ago they last chose that
  select concat_ws(' ', s.email_on::text, s.summary, s.report::text, extract(day from now() - s.report_at)) from public.alert_settings s where s.user_id::text = '00000000-0000-0000-0000-00000000000' || who;
$$;

-- before anyone changes a setting
select pg_temp.act_as('sender');
select is(pg_temp.work('a'), null, 'someone who watches nothing and never asked isn’t in the sender’s list');
select is(pg_temp.work('d'), null, 'nor is someone who only asked for a summary');
select is(pg_temp.work('c'), null, 'nor an address that was never confirmed');
select is(pg_temp.work('b') ->> 'report', 'true', 'the tick from signing up is passed on, even for someone who watches nothing');
select is((pg_temp.work('b') ->> 'joined')::timestamptz, now() - interval '8 days', 'with the date they signed up');
select is(jsonb_array_length(pg_temp.work('b') -> 'watches'), 0, 'and an empty watchlist');

-- switching it on and off
select pg_temp.act_as('a');
select lives_ok($$insert into alert_settings (rises) values (true)$$, 'A saves another setting');
select pg_temp.act_as('owner');
select is(pg_temp.settings('a'), 'true off false', 'which doesn’t ask for the report');
select pg_temp.act_as('a');
select lives_ok($$insert into alert_settings (report) values (true) on conflict (user_id) do update set report = excluded.report$$, 'A can ask for it');
select throws_ok($$update alert_settings set report_at = now() - interval '1 year'$$, '42501', null, 'but can’t change when that was');
select throws_ok($$insert into alert_settings (user_id, report) values ('00000000-0000-0000-0000-00000000000b', true)$$, '42501', null, 'and can’t ask for B');
select throws_ok('select report_asked()', '42501', null, 'nobody can call the part that keeps the date');
select pg_temp.act_as('owner');
select is(pg_temp.settings('a'), 'true off true 0', 'the date is kept');
update alert_settings set report_at = now() - interval '5 days' where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.act_as('a');
update alert_settings set rises = false, report = true;
select pg_temp.act_as('owner');
select is(pg_temp.settings('a'), 'true off true 5', 'another setting leaves it alone');
select pg_temp.act_as('sender');
select is(pg_temp.work('a') #>> '{settings,report}', 'true', 'and the sender is told');
select isnt(pg_temp.work('a') #>> '{settings,report_at}', null, 'with the date');

select pg_temp.act_as('b');
select is((select count(*)::int from alert_settings), 0, 'B cannot see A''s settings');
with t as (update alert_settings set report = false returning 1) select is((select count(*)::int from t), 0, 'or change them');
select lives_ok($$insert into alert_settings (summary, report) values ('weekly', true)$$, 'B, who ticked the box, saves a setting');
select pg_temp.act_as('owner');
select is(pg_temp.settings('b'), 'true weekly true 8', 'and still asked for it on the day they signed up');
select pg_temp.act_as('b');
update alert_settings set report = false;
select pg_temp.act_as('owner');
select is(pg_temp.settings('b'), 'true weekly false 0', 'switching it off is dated too');
select is(pg_temp.settings('a'), 'true off true 5', 'and A''s is as it was');
select pg_temp.act_as('');
select throws_ok('select report from alert_settings', '42501', null, 'visitors cannot read who asked');

-- the email
select pg_temp.act_as('sender');
select isnt(public.record_alerts('00000000-0000-0000-0000-00000000000a', 0, '{"report": "2027-01-10"}', '[{"id": "00000000-0000-0000-0000-0000000000e1", "kind": "report", "detail": {"date": "2027-01-10"}}]'), null, 'a report is saved like any other email');
select isnt(public.record_alerts('00000000-0000-0000-0000-00000000000b', 0, '{}', '[{"id": "00000000-0000-0000-0000-0000000000e2", "kind": "report", "detail": {"date": "2027-01-10", "summary": {}}}]'), null, 'with a summary in it or without');
select is((select count(*)::int from public.emails where kind = 'report' and detail -> 'summary' is null and user_id::text like '00000000-0000-0000-0000-%'), 1, 'and the sender can count the ones without');
select is(pg_temp.work('a') #>> '{seen,report}', '2027-01-10', 'it remembers which one A had');
select throws_ok($$select public.record_alerts('00000000-0000-0000-0000-00000000000a', 1, '{}', '[{"id": "00000000-0000-0000-0000-0000000000e3", "kind": "advert", "detail": {}}]')$$, '23514', null, 'no other kind can be made');
select pg_temp.act_as('a');
select is((select count(*)::int from emails), 1, 'A can read theirs, and not B''s');

-- stopping it without logging in
select pg_temp.act_as('owner');
select set_config('test.a', (select token::text from alert_people where user_id::text like '%-00000000000a'), true), set_config('test.b', (select token::text from alert_people where user_id::text like '%-00000000000b'), true);
insert into alert_people (user_id) values ('00000000-0000-0000-0000-00000000000e');
select set_config('test.e', (select token::text from alert_people where user_id::text like '%-00000000000e'), true);
update alert_settings set summary = 'daily' where user_id::text like '%-00000000000a';
update alert_settings set report = true where user_id::text like '%-00000000000b';
select pg_temp.act_as('');
select is(unsubscribe(gen_random_uuid(), 'report'), false, 'a made-up code does nothing');
select is(unsubscribe(current_setting('test.a')::uuid, 'report'), true, 'the link in A''s email works');
select is(unsubscribe(current_setting('test.b')::uuid, 'report'), true, 'and in B''s');
select is(unsubscribe(current_setting('test.e')::uuid, 'report'), true, 'and for someone who never changed a setting');
select pg_temp.act_as('owner');
select is(pg_temp.settings('a'), 'true daily false 0', 'A gets no report, and still gets alerts and a daily summary');
select is(pg_temp.settings('b'), 'true off false 0', 'B''s weekly summary comes in the same email, so it stops too');
select is(pg_temp.settings('e'), 'true off false 0', 'the same goes for the box ticked when signing up');
update alert_settings set report = true, summary = 'weekly' where user_id::text like '%-00000000000b';
select pg_temp.act_as('');
select is(unsubscribe(current_setting('test.b')::uuid), true, 'a link without that turns everything off');
select is(unsubscribe(current_setting('test.a')::uuid, 'something else'), true, 'and so does anything else it could say');
select pg_temp.act_as('owner');
select is(pg_temp.settings('b'), 'false weekly true 0', 'but keeps what they had chosen');
select is(pg_temp.settings('a'), 'false daily false 0', 'for A too');
select * from finish();
rollback;
