begin;
\ir _support/setup.inc
select no_plan();

create function test_helpers.state(patch jsonb default '{}')
returns jsonb language sql immutable as $$
  select jsonb_build_object('next_check_in_s', 600, 'battery_pct', 80, 'charging', true,
    'power_saver', true, 'location_permission', 'always', 'location_services', true,
    'app_state', 'background') || patch;
$$;
create function test_helpers.checkin(patch jsonb default '{}')
returns jsonb language sql as $$
  select public.device_checkin(d.id, d.source_epoch, test_helpers.state(patch))
  from public.devices d join public.user_settings s on s.active_device_id = d.id
  where s.user_id = auth.uid();
$$;
create function test_helpers.presence()
returns text language sql stable as $$
  select app.presence_of(d) from public.devices d
  where d.id = (test_helpers.load('device')->>'device_id')::uuid;
$$;
grant execute on all functions in schema test_helpers to authenticated;
-- Isolate from any local dev devices (rolled back with the test).
update public.devices set next_check_in_at = null;

insert into public.relationships(user_a,user_b) values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.save('device',public.register_device(repeat('a',64),'android',null,null,null));
select public.update_settings(true);
select test_helpers.ingest(1);
select public.set_sharing_grant('00000000-0000-0000-0000-000000000002','precise',true,true,true,true,null);

-- Before any check-in presence is unknown (old clients never claim offline).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.get_visible_people()->0->>'presence', 'unknown', 'Never checked in => unknown');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Check-in validation and storage
-- ---------------------------------------------------------------------------
select throws_ok($$select test_helpers.checkin('{"next_check_in_s":59}')$$, '22023', 'invalid_state', 'next_check_in_s below 60 rejected');
select throws_ok($$select test_helpers.checkin('{"next_check_in_s":7201}')$$, '22023', 'invalid_state', 'next_check_in_s above 7200 rejected');
select throws_ok($$select test_helpers.checkin('{"next_check_in_s":90.5}')$$, '22023', 'invalid_state', 'Fractional next_check_in_s rejected');
select throws_ok($$select test_helpers.checkin('{"next_check_in_s":"600"}')$$, '22023', 'invalid_state', 'String next_check_in_s rejected');
select throws_ok($$select test_helpers.checkin('{"battery_pct":101}')$$, '22023', 'invalid_state', 'Battery above 100 rejected');
select throws_ok($$select test_helpers.checkin('{"charging":"yes"}')$$, '22023', 'invalid_state', 'Non-boolean charging rejected');
select throws_ok($$select test_helpers.checkin('{"location_permission":"sometimes"}')$$, '22023', 'invalid_state', 'Unknown permission rejected');
select throws_ok($$select test_helpers.checkin('{"app_state":"zombie"}')$$, '22023', 'invalid_state', 'Unknown app_state rejected');
select throws_ok($$select test_helpers.checkin('{"lat":4.7}')$$, '22023', 'invalid_state', 'Unknown keys rejected (no coordinates in presence)');
select throws_ok($$select public.device_checkin((test_helpers.load('device')->>'device_id')::uuid, 1,
  test_helpers.state() - 'location_services')$$, '22023', 'invalid_state', 'Missing location_services rejected');
select throws_ok($$select public.device_checkin((test_helpers.load('device')->>'device_id')::uuid, 1, '[]')$$,
  '22023', 'invalid_state', 'Non-object state rejected');

reset role;
update public.devices set last_seen_at = now() - interval '1 hour' where id = (test_helpers.load('device')->>'device_id')::uuid;
set local role authenticated;
select is(test_helpers.checkin()->>'stale_source', 'false', 'Valid check-in from the source device');
select is(public.device_checkin((test_helpers.load('device')->>'device_id')::uuid, 0, test_helpers.state())->>'stale_source',
  'true', 'Stale source epoch is flagged');
select is((select next_check_in_at from public.devices where id = (test_helpers.load('device')->>'device_id')::uuid),
  now() + interval '600 seconds', 'next_check_in_at stored');
select is((select last_seen_at from public.devices where id = (test_helpers.load('device')->>'device_id')::uuid),
  now(), 'Check-in refreshes last_seen_at');
select is((select presence_state from public.devices where id = (test_helpers.load('device')->>'device_id')::uuid),
  '{"battery_pct":80,"charging":true,"power_saver":true,"location_permission":"always","location_services":true,"app_state":"background"}'::jsonb,
  'Normalized presence state stored');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.device_checkin((test_helpers.load('device')->>'device_id')::uuid, 1, test_helpers.state())$$,
  'P0403', 'device_revoked', 'Cannot check in for another user''s device');
select throws_ok($$update public.devices set next_check_in_at = now()$$, '42501', null, 'Direct device writes stay closed');
set local role anon;
select throws_ok($$select public.device_checkin(gen_random_uuid(), 1, '{}')$$, '42501', null, 'anon cannot check in');
reset role;

-- ---------------------------------------------------------------------------
-- Presence exposed to an authorized viewer
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.get_visible_people()->0->>'presence', 'online', 'Fresh check-in => online');
select is((public.get_visible_people()->0->>'online_at')::timestamptz, now(), 'online_at is the source device last contact');
select is(public.get_visible_people()->0->>'power_saver', 'true', 'power_saver exposed with battery permission');
select is(public.get_visible_people()->0->>'charging', 'true', 'charging exposed with battery permission');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.get_visible_people(), '[]'::jsonb, 'Viewer without a grant sees nothing');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.set_sharing_grant('00000000-0000-0000-0000-000000000002','precise',true,true,false,true,null);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.get_visible_people()->0->'power_saver', 'null'::jsonb, 'power_saver hidden without battery permission');
select is(public.get_visible_people()->0->'charging', 'null'::jsonb, 'charging hidden without battery permission');
reset role;

-- ---------------------------------------------------------------------------
-- Presence states (times faked as postgres)
-- ---------------------------------------------------------------------------
-- Stationary for hours but still checking in => online.
update public.location_latest set observed_at = now() - interval '6 hours'
  where user_id = '00000000-0000-0000-0000-000000000001';
update public.devices set last_seen_at = now() - interval '2 minutes',
  next_check_in_at = now() + interval '8 minutes', ping_first_at = null, ping_sent_at = null where id = (test_helpers.load('device')->>'device_id')::uuid;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.get_visible_people()->0->>'presence', 'online', 'Location 6 h old but checked in 2 min ago => online');
reset role;

update public.devices set next_check_in_at = now() - interval '9 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'online', 'Within the 10 min grace => online');

update public.devices set push_token = 'ExponentPushToken[test]',
  last_seen_at = now() - interval '30 minutes', next_check_in_at = now() - interval '15 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'unreachable', 'Overdue, not pinged yet => unreachable');

update public.devices set ping_sent_at = now() - interval '5 minutes', ping_first_at = now() - interval '5 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'unreachable', 'Ping sent < 10 min ago => still unreachable');

update public.devices set ping_sent_at = now() - interval '11 minutes', ping_first_at = now() - interval '11 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'offline', 'Unanswered ping >= 10 min => offline');

update public.devices set ping_sent_at = now(), ping_first_at = now() - interval '45 minutes',
  next_check_in_at = now() - interval '60 minutes', last_seen_at = now() - interval '70 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'offline', 'A re-ping does not flip offline back to unreachable');

update public.devices set last_seen_at = now() - interval '1 minute' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'unreachable', 'Contact after the ping cancels offline');

update public.devices set push_token = null, ping_sent_at = null, ping_first_at = null,
  next_check_in_at = now() - interval '30 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'unreachable', 'No push token: not offline yet at +30 min');
update public.devices set next_check_in_at = now() - interval '41 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'offline', 'No push token: offline after +40 min');

update public.devices set next_check_in_at = now() + interval '10 minutes',
  presence_state = presence_state || '{"location_services":false}' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'location_off', 'Location services off => location_off');
update public.devices set presence_state = presence_state || '{"location_services":true,"location_permission":"none"}' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(test_helpers.presence(), 'location_off', 'Permission none => location_off');
update public.devices set presence_state = presence_state || '{"location_permission":"always"}' where id = (test_helpers.load('device')->>'device_id')::uuid;

-- ---------------------------------------------------------------------------
-- Wake ping selection
-- ---------------------------------------------------------------------------
update public.devices set push_token = 'ExponentPushToken[test]', ping_sent_at = null, ping_first_at = null,
  last_seen_at = now() - interval '30 minutes', next_check_in_at = now() - interval '15 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(app.ping_overdue_devices(), 1, 'Overdue source device is pinged');
select is((select count(*) from public.outbox where kind = 'checkin'
           and device_id = (test_helpers.load('device')->>'device_id')::uuid and notification_id is null),
  1::bigint, 'Silent check-in queued in the outbox');
select is((select ping_sent_at from public.devices where id = (test_helpers.load('device')->>'device_id')::uuid), now(), 'ping_sent_at recorded');
select is(app.ping_overdue_devices(), 0, 'Not pinged again right away');
update public.devices set ping_sent_at = now() - interval '20 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(app.ping_overdue_devices(), 0, 'Not re-pinged within 30 min');
update public.devices set ping_sent_at = now() - interval '31 minutes', ping_first_at = now() - interval '31 minutes',
  last_seen_at = now() - interval '60 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(app.ping_overdue_devices(), 1, 'Re-pinged after 30 min');
select is((select ping_first_at from public.devices where id = (test_helpers.load('device')->>'device_id')::uuid), now() - interval '31 minutes', 'Re-ping keeps the episode start');
select is(test_helpers.presence(), 'offline', 'Still offline after a re-ping');

update public.devices set next_check_in_at = now() - interval '5 minutes', ping_sent_at = null where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(app.ping_overdue_devices(), 0, 'Within grace: no ping');
update public.devices set next_check_in_at = now() - interval '15 minutes', last_seen_at = now() - interval '8 days' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(app.ping_overdue_devices(), 0, 'Silent for a week: stop pinging');

update public.devices set last_seen_at = now() - interval '30 minutes', ping_sent_at = now() - interval '40 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.checkin();
reset role;
select is(app.ping_overdue_devices(), 0, 'Not picked after a fresh check-in');
select is(test_helpers.presence(), 'online', 'Fresh check-in => online again');
select is((select ping_first_at from public.devices where id = (test_helpers.load('device')->>'device_id')::uuid), null, 'Check-in closes the overdue episode');

update public.devices set push_token = null, next_check_in_at = now() - interval '15 minutes' where id = (test_helpers.load('device')->>'device_id')::uuid;
select is(app.ping_overdue_devices(), 0, 'No push token: nothing to ping');

-- Revoking the source device yields unknown presence.
set local role authenticated;
select public.revoke_device((test_helpers.load('device')->>'device_id')::uuid);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.get_visible_people()->0->>'presence', 'unknown', 'Revoked source device => unknown');
select is(public.get_visible_people()->0->'online_at', 'null'::jsonb, 'Revoked source device => no online_at');

select * from finish();
rollback;
