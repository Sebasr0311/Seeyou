-- End-to-end user journeys through every RPC / table read the app uses (see src/core/api/api.ts).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
create schema if not exists e2e;
drop table if exists e2e.out;
create table e2e.out (step text primary key, value jsonb);
create table if not exists e2e.kv (k text primary key, v text);
truncate e2e.kv;
grant usage on schema e2e to authenticated;
grant all on e2e.out, e2e.kv to authenticated;

create or replace function e2e.as_user(email text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users u where u.email = as_user.email), 'role', 'authenticated')::text, false);
end $$;
create or replace function e2e.put(step text, v jsonb) returns jsonb language sql as $$
  insert into e2e.out values (step, v) on conflict (step) do update set value = excluded.value returning value $$;
create or replace function e2e.set(k text, v text) returns text language sql as $$
  insert into e2e.kv values (k, v) on conflict (k) do update set v = excluded.v returning v $$;
create or replace function e2e.get(k text) returns text language sql stable as $$ select v from e2e.kv where kv.k = get.k $$;
create or replace function e2e.uid(email text) returns uuid language sql stable security definer as $$
  select id from auth.users u where u.email = uid.email $$;
create or replace function e2e.sample(n int, lat float8, lng float8, age_s int default 30) returns jsonb language sql as $$
  select jsonb_build_object('sample_id', gen_random_uuid(), 'sequence', n,
    'observed_at', to_char((now() - make_interval(secs => age_s)) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'latitude', lat, 'longitude', lng, 'horizontal_accuracy_m', 8, 'speed_mps', 1.4, 'speed_accuracy_mps', 0.5,
    'heading', 90, 'activity', 'WALKING', 'activity_source', 'OS', 'activity_confidence', 80, 'vehicle', null,
    'battery_pct', 64, 'charging', false) $$;
grant execute on all functions in schema e2e to authenticated;

-- 1. Sign-up (Supabase Auth inserts into auth.users; the trigger provisions profile + settings)
insert into auth.users (email, raw_user_meta_data) values
  ('ana@e2e.test', '{"display_name":"Ana Torres"}'),
  ('beto@e2e.test', '{"display_name":"Beto Díaz"}'),
  ('carla@e2e.test', '{"display_name":"Carla Ruiz"}'),
  ('dani@e2e.test', '{"display_name":"Dani"}');

set role authenticated;
select no_plan();

-- 2. Onboarding: profile, device registration (location source), settings
select e2e.as_user('ana@e2e.test');
select ok((e2e.put('get_me', public.get_me()) ->> 'display_name') = 'Ana Torres', 'Sign-up provisions profile (get_me)');
select e2e.put('register_device', public.register_device(repeat('a', 64), 'android', 'Pixel 8', '1.0.0', 'ExponentPushToken[ana]'));
select ok((select (value ->> 'is_location_source')::boolean from e2e.out where step = 'register_device'), 'First device becomes location source');
select e2e.set('ana_dev', (select value ->> 'device_id' from e2e.out where step = 'register_device'));
select lives_ok($$select public.update_settings(true, 7::smallint, 'metric')$$, 'Settings: history on, 7 days, metric');
select lives_ok($$select public.update_profile('Ana T.', null, 'es')$$, 'Edit profile name + locale');
select is(public.get_me() ->> 'display_name', 'Ana T.', 'Profile name persisted');
select is((public.get_me() -> 'settings' ->> 'retention_days')::int, 7, 'Retention persisted');
-- devices screen reads the table directly
select is((select count(*) from public.devices), 1::bigint, 'Devices list (direct read) shows own device');

select e2e.as_user('beto@e2e.test');
select e2e.set('beto_dev', public.register_device(repeat('b', 64), 'ios', 'iPhone 15', '1.0.0', null) ->> 'device_id');
select e2e.as_user('carla@e2e.test');
select e2e.set('carla_dev', public.register_device(repeat('c', 64), 'ios', 'iPhone 13', '1.0.0', null) ->> 'device_id');

-- 3. Invitation: create -> preview -> accept (QR / code flow)
select e2e.as_user('ana@e2e.test');
select e2e.put('create_invitation', public.create_invitation());
select is(length(replace((select value ->> 'code' from e2e.out where step = 'create_invitation'), '-', '')), 10, 'Invitation code has 10 chars');
select e2e.set('code', (select value ->> 'code' from e2e.out where step = 'create_invitation'));
select e2e.as_user('beto@e2e.test');
select e2e.put('preview_invitation', public.preview_invitation(e2e.get('code')));
select is((select value ->> 'display_name' from e2e.out where step = 'preview_invitation'), 'Ana T.', 'Preview shows issuer');
select e2e.put('accept_invitation', public.accept_invitation(e2e.get('code')));
select is((select value ->> 'contact_id' from e2e.out where step = 'accept_invitation'), e2e.uid('ana@e2e.test')::text, 'Accept returns contact id');
select lives_ok($$select public.accept_invitation(e2e.get('code'))$$, 'Re-accept by same user is idempotent');
select e2e.as_user('dani@e2e.test');
select throws_ok($$select public.accept_invitation(e2e.get('code'))$$, 'P0001', 'invitation_invalid', 'Used invitation rejected for anyone else');
select e2e.as_user('beto@e2e.test');
select e2e.put('list_contacts', public.list_contacts());
select is(jsonb_array_length(public.list_contacts()), 1, 'Beto sees Ana as contact');
-- Carla connects to Ana too
select e2e.as_user('ana@e2e.test');
select e2e.set('code2', public.create_invitation() ->> 'code');
select e2e.as_user('carla@e2e.test');
select lives_ok($$select public.accept_invitation(e2e.get('code2'))$$, 'Carla accepts second invitation');
select is((select count(*) from public.profiles where id = e2e.uid('ana@e2e.test')), 1::bigint, 'Connected user sees contact profile (policy helper)');
reset role;
insert into storage.objects (bucket_id, name) values ('avatars', e2e.uid('ana@e2e.test') || '/a.jpg'), ('avatars', 'not-a-uuid/x.jpg');
set role authenticated;
select is((select count(*) from storage.objects where name like e2e.uid('ana@e2e.test') || '/%'), 1::bigint, 'Contact can read avatar');
select is((select count(*) from storage.objects where name like 'not-a-uuid/%'), 0::bigint, 'Malformed avatar folder never matches (and never throws)');
select e2e.as_user('dani@e2e.test');
select is((select count(*) from storage.objects), 0::bigint, 'Stranger cannot read avatars');
select e2e.as_user('carla@e2e.test');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('avatars', auth.uid() || '/me.jpg')$$, 'Owner uploads into own folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('avatars', e2e.uid('ana@e2e.test') || '/evil.jpg')$$, '42501', null, 'Cannot upload into someone else folder');
-- cancel flow
select e2e.as_user('ana@e2e.test');
select e2e.set('inv3', public.create_invitation() ->> 'id');
select lives_ok($$select public.cancel_invitation(e2e.get('inv3')::uuid)$$, 'Cancel pending invitation');
select is((select count(*) from public.notifications where type = 'invitation_accepted'), 2::bigint, 'Issuer notified of both acceptances');

-- 4. Sharing: friendship alone shows nothing; grant -> visible; scope/attributes respected
select e2e.as_user('beto@e2e.test');
select is(public.get_visible_people(), '[]'::jsonb, 'No grant => nothing visible');
select e2e.as_user('ana@e2e.test');
select e2e.put('set_sharing_grant', public.set_sharing_grant(e2e.uid('beto@e2e.test'), 'precise', true, true, true, true, 60));
select is((select value ->> 'status' from e2e.out where step = 'set_sharing_grant'), 'active', 'Grant precise 60 min to Beto');
select lives_ok($$select public.set_sharing_grant(e2e.uid('carla@e2e.test'), 'approximate', false, false, false, false, null)$$, 'Grant approximate to Carla until revoked');
select e2e.put('get_my_audience', public.get_my_audience());
select is(jsonb_array_length(public.get_my_audience()), 2, 'Audience lists both viewers');
-- location engine: check-in + ingest
select e2e.put('device_checkin', public.device_checkin(e2e.get('ana_dev')::uuid, 1, jsonb_build_object(
  'next_check_in_s', 300, 'battery_pct', 64, 'charging', false, 'power_saver', false,
  'location_permission', 'always', 'location_services', true, 'app_state', 'background')));
select ok((select (value ->> 'is_location_source')::boolean from e2e.out where step = 'device_checkin'), 'Check-in accepted');
select e2e.put('ingest_locations', public.ingest_locations(e2e.get('ana_dev')::uuid, 1,
  jsonb_build_array(e2e.sample(1, 10.4631, -73.2532, 60), e2e.sample(2, 10.4636, -73.2530, 20))));
select is(jsonb_array_length((select value -> 'accepted' from e2e.out where step = 'ingest_locations')), 2, 'Ingest accepts both samples');
select lives_ok($$select public.ingest_locations(e2e.get('ana_dev')::uuid, 1, jsonb_build_array(e2e.sample(2, 10.4636, -73.2530, 20)))$$, 'Replayed sequence does not error');
select e2e.as_user('beto@e2e.test');
select e2e.put('get_visible_people', public.get_visible_people());
select is(jsonb_array_length(public.get_visible_people()), 1, 'Beto sees Ana on the map');
select is(public.get_visible_people() -> 0 -> 'location' ->> 'scope', 'precise', 'Beto gets precise scope');
select is((public.get_visible_people() -> 0 -> 'location' ->> 'battery_pct')::int, 64, 'Battery shared when allowed');
select e2e.as_user('carla@e2e.test');
select is(public.get_visible_people() -> 0 -> 'location' ->> 'scope', 'approximate', 'Carla gets approximate scope');
select ok(public.get_visible_people() -> 0 -> 'location' ->> 'battery_pct' is null, 'Battery hidden when not allowed');
select isnt((public.get_visible_people() -> 0 -> 'location' ->> 'lat')::float8, 10.4636::float8, 'Approximate never returns the precise point');
-- pause / resume
select e2e.as_user('ana@e2e.test');
select lives_ok($$select public.set_sharing_paused(true)$$, 'Pause sharing');
select e2e.as_user('beto@e2e.test');
select ok(coalesce(public.get_visible_people() -> 0 -> 'location', 'null'::jsonb) = 'null'::jsonb
  or jsonb_array_length(public.get_visible_people()) = 0, 'Paused owner shows no live location');
select e2e.as_user('ana@e2e.test');
select lives_ok($$select public.set_sharing_paused(false)$$, 'Resume sharing');

-- 5. Places + geofence alerts (request -> accept -> list -> revoke)
select e2e.put('upsert_place', to_jsonb(public.upsert_place(null, 'Casa', 'home', 10.4631, -73.2532, 200)));
select e2e.set('place', (select value #>> '{}' from e2e.out where step = 'upsert_place'));
select lives_ok($$select public.upsert_place(e2e.get('place')::uuid, 'Casa de Ana', 'home', 10.4631, -73.2532, 300)$$, 'Edit place');
select e2e.put('request_geofence', to_jsonb(public.request_geofence(e2e.get('place')::uuid, e2e.uid('beto@e2e.test'), e2e.uid('ana@e2e.test'), 'arrival')));
select e2e.set('rule', (select value #>> '{}' from e2e.out where step = 'request_geofence'));
select e2e.as_user('beto@e2e.test');
select e2e.put('list_geofence_requests', public.list_geofence_requests());
select is(jsonb_array_length(public.list_geofence_requests()), 1, 'Subject sees pending geofence request');
select lives_ok($$select public.respond_geofence(e2e.get('rule')::uuid, true)$$, 'Subject accepts geofence');
select e2e.as_user('ana@e2e.test');
select e2e.put('list_places', public.list_places());
select is(public.list_places() -> 0 -> 'rules' -> 0 ->> 'status', 'active', 'Rule active on owner place');
select lives_ok($$select public.revoke_geofence(e2e.get('rule')::uuid)$$, 'Revoke geofence');

-- 6. Trips: start -> active -> visible to viewer -> end -> listed
select e2e.put('start_trip', to_jsonb(public.start_trip('car', 'Casa de Ana', 10.4631, -73.2532, 60, array[e2e.uid('beto@e2e.test')])));
select e2e.set('trip', (select value #>> '{}' from e2e.out where step = 'start_trip'));
select e2e.put('get_active_trip', public.get_active_trip());
select is(public.get_active_trip() ->> 'id', e2e.get('trip'), 'Active trip returned');
select e2e.as_user('beto@e2e.test');
select is(public.get_visible_people() -> 0 -> 'trip' ->> 'id', e2e.get('trip'), 'Viewer sees trip on person');
select e2e.as_user('ana@e2e.test');
select lives_ok($$select public.end_trip(e2e.get('trip')::uuid, true)$$, 'End trip (arrived)');
select is(public.get_active_trip(), null, 'No active trip after ending');
select e2e.put('list_trips', public.list_trips(50));
select is(public.list_trips(50) -> 0 ->> 'state', 'COMPLETED', 'Trip listed as completed');

-- 7. History
select e2e.put('get_my_history', public.get_my_history(now() - interval '1 day', now() + interval '1 minute'));
select ok(jsonb_array_length(public.get_my_history(now() - interval '1 day', now() + interval '1 minute')) >= 1, 'History returns own samples');
select lives_ok($$select public.delete_my_history()$$, 'Delete history');
select is(jsonb_array_length(coalesce(public.get_my_history(now() - interval '1 day', now() + interval '1 minute'), '[]')), 0, 'History empty after delete');

-- 8. Circles
select e2e.put('create_circle', to_jsonb(public.create_circle('Familia', '🏠', array[e2e.uid('beto@e2e.test')])));
select e2e.set('circle', (select value #>> '{}' from e2e.out where step = 'create_circle'));
select lives_ok($$select public.add_circle_member(e2e.get('circle')::uuid, e2e.uid('carla@e2e.test'))$$, 'Add circle member');
select e2e.put('list_circles', public.list_circles());
select is(jsonb_array_length(public.list_circles() -> 0 -> 'members'), 3, 'Circle has 3 members');
select e2e.as_user('carla@e2e.test');
select lives_ok($$select public.leave_circle(e2e.get('circle')::uuid)$$, 'Member leaves circle');
select is(jsonb_array_length(public.list_circles()), 0, 'Circle gone for leaver');

-- 9. SOS: emergency contacts -> trigger -> recipient sees + acks -> owner cancels
select e2e.as_user('ana@e2e.test');
select lives_ok($$select public.set_emergency_contacts(array[e2e.uid('beto@e2e.test'), e2e.uid('carla@e2e.test')])$$, 'Set emergency contacts');
select is((select count(*) from public.emergency_contacts where owner_id = auth.uid()), 2::bigint, 'Emergency contacts (direct read)');
select e2e.put('trigger_sos', public.trigger_sos(10.4636, -73.2530, 12));
select is((select (value ->> 'recipients')::int from e2e.out where step = 'trigger_sos'), 2, 'SOS sent to 2 recipients');
select e2e.set('sos', (select value ->> 'id' from e2e.out where step = 'trigger_sos'));
-- myActiveSos (direct read with embedded count)
select is((select count(*) from public.sos_sessions where state = 'active' and expires_at > now()), 1::bigint, 'Owner sees active SOS');
select e2e.as_user('beto@e2e.test');
select is((select count(*) from public.sos_sessions), 0::bigint, 'Recipient cannot read owner SOS rows directly (myActiveSos stays owner-only)');
select e2e.put('get_sos', public.get_sos(e2e.get('sos')::uuid));
select is(public.get_sos(e2e.get('sos')::uuid) ->> 'state', 'active', 'Recipient opens SOS');
select lives_ok($$select public.ack_sos(e2e.get('sos')::uuid)$$, 'Recipient acknowledges');
select e2e.as_user('dani@e2e.test');
select ok(coalesce(public.get_sos(e2e.get('sos')::uuid), 'null'::jsonb) = 'null'::jsonb, 'Stranger cannot open SOS (null)');
select e2e.as_user('ana@e2e.test');
select lives_ok($$select public.cancel_sos(e2e.get('sos')::uuid)$$, 'Owner cancels SOS');

-- 10. Notifications
select e2e.as_user('beto@e2e.test');
select e2e.put('list_notifications', public.list_notifications(60));
select ok(jsonb_array_length(public.list_notifications(60)) >= 3, 'Beto has notifications (sharing, trip, sos...)');
select lives_ok($$select public.mark_notifications_read()$$, 'Mark all read');
select is((select count(*) from jsonb_array_elements(public.list_notifications(60)) n where n ->> 'read_at' is null), 0::bigint, 'All read');

-- 11. Devices: second device, switch source, revoke
select e2e.as_user('ana@e2e.test');
select e2e.set('ana_dev2', public.register_device(repeat('d', 64), 'ios', 'iPad', '1.0.0', null) ->> 'device_id');
select lives_ok($$select public.set_location_source(e2e.get('ana_dev2')::uuid)$$, 'Switch location source');
select ok((public.ingest_locations(e2e.get('ana_dev')::uuid, 1, jsonb_build_array(e2e.sample(3, 10.46, -73.25))) ->> 'stale_source')::boolean, 'Old source told it is stale');
select lives_ok($$select public.revoke_device(e2e.get('ana_dev')::uuid)$$, 'Revoke old device');
select throws_ok($$select public.ingest_locations(e2e.get('ana_dev')::uuid, 2, jsonb_build_array(e2e.sample(4, 10.46, -73.25)))$$, null, null, 'Revoked device cannot upload');

-- 12. Safety controls: revoke grant, block (silent), report, unblock, remove contact
select lives_ok($$select public.revoke_sharing_grant(e2e.uid('carla@e2e.test'))$$, 'Stop sharing with Carla');
select e2e.as_user('carla@e2e.test');
select is(public.get_visible_people(), '[]'::jsonb, 'Carla no longer sees Ana');
select lives_ok($$select public.report_user(e2e.uid('ana@e2e.test'), 'spam', '')$$, 'Report user');
select lives_ok($$select public.block_user(e2e.uid('ana@e2e.test'))$$, 'Block user');
select e2e.put('list_blocked', public.list_blocked());
select is(jsonb_array_length(public.list_blocked()), 1, 'Blocked list');
select e2e.as_user('ana@e2e.test');
select is((select count(*) from jsonb_array_elements(public.list_contacts()) c where c ->> 'id' = e2e.uid('carla@e2e.test')::text), 0::bigint, 'Blocked user disappears from blocker contacts');
select is((select count(*) from public.notifications where type::text like '%block%'), 0::bigint, 'Block is silent (no notification)');
select e2e.as_user('carla@e2e.test');
select lives_ok($$select public.unblock_user(e2e.uid('ana@e2e.test'))$$, 'Unblock');
select e2e.as_user('beto@e2e.test');
select lives_ok($$select public.remove_contact(e2e.uid('ana@e2e.test'))$$, 'Remove contact');
select is(public.get_visible_people(), '[]'::jsonb, 'Removed contact => nothing visible');

-- 13. Data: export
select e2e.as_user('ana@e2e.test');
select e2e.put('export_my_data', public.export_my_data());
select ok(public.export_my_data() ? 'profile', 'Export contains profile');


-- 14b. Hardening: helper functions are not client-callable; profile visibility via policies
select e2e.as_user('dani@e2e.test');
select throws_ok($$select * from app.localized_notification('sos', e2e.uid('ana@e2e.test'), null, '', '')$$, '42501', null, 'Stranger cannot call localized_notification (name leak)');
select throws_ok($$select app.are_connected(e2e.uid('ana@e2e.test'), e2e.uid('carla@e2e.test'))$$, '42501', null, 'Stranger cannot probe the relationship graph');
select is((select count(*) from public.profiles where id <> auth.uid()), 0::bigint, 'Stranger sees no other profiles');
select e2e.as_user('ana@e2e.test');
select is((select count(*) from public.circle_members), (select count(*) from public.circle_members), 'Circle members policy evaluates');
select lives_ok($$select public.release_push_token(e2e.get('ana_dev2')::uuid)$$, 'Sign-out releases push token');
select is((select push_token from public.devices where id = e2e.get('ana_dev2')::uuid), null, 'Push token cleared');
select e2e.as_user('beto@e2e.test');
select e2e.set('beto_tok', 'ExponentPushToken[beto]');
select lives_ok($$select public.register_device(repeat('b', 64), 'ios', 'iPhone 15', '1.0.0', 'ExponentPushToken[beto]')$$, 'Beto registers push token');
select e2e.as_user('dani@e2e.test');
select lives_ok($$select public.release_push_token(e2e.get('beto_dev')::uuid)$$, 'Releasing someone else device is a no-op');
reset role;
select is((select push_token from public.devices where id = e2e.get('beto_dev')::uuid), 'ExponentPushToken[beto]', 'Other user token untouched');
set role authenticated;

-- 14. Realtime: private topic isolation
select is((select count(*) from realtime.messages where topic not like 'user:%'), 0::bigint, 'All broadcasts go to private user topics');

-- 15. Anonymous cannot call anything
reset role;
set role anon;
select throws_ok($$select public.get_visible_people()$$, '42501', null, 'Anon blocked');
reset role;
select * from finish();
rollback;
