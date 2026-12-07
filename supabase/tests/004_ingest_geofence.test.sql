begin;
\ir _support/setup.inc
select no_plan();
insert into public.relationships(user_a,user_b) values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.save('device',public.register_device(repeat('a',64),'android',null,null,null));
select is(test_helpers.ingest(1)->'rejected'->0->>'code','no_purpose','Capture without purpose is rejected');
select public.update_settings(true);
select test_helpers.save('first',test_helpers.ingest(2));
select is(jsonb_array_length(test_helpers.load('first')->'accepted'),1,'Valid observation accepted');
select is(jsonb_array_length(test_helpers.ingest(2)->'duplicates'),1,'Duplicate sample id detected');
select is((select count(*) from public.location_samples),1::bigint,'Duplicate never adds history');
select is(test_helpers.ingest(3,91)->'rejected'->0->>'code','out_of_range','Latitude outside range rejected');
select is(test_helpers.ingest(4,4.7,181)->'rejected'->0->>'code','out_of_range','Longitude outside range rejected');
select throws_ok($$select public.ingest_locations((test_helpers.load('device')->>'device_id')::uuid,1,'[]')$$,'22023','invalid_batch','Empty upload rejected');
select is(public.ingest_locations((test_helpers.load('device')->>'device_id')::uuid,0,
  jsonb_build_array(test_helpers.sample(5)))->>'stale_source','true','Stale source epoch rejected');
select is((select count(*) from public.location_samples),1::bigint,'Invalid/stale observations do not add history');
select test_helpers.ingest(6,5,-75,120);
select is((select seq from public.location_latest),2::bigint,'Older observation does not replace latest');
select public.set_location_source((test_helpers.load('device')->>'device_id')::uuid);
select test_helpers.ingest(7,6,-76,110);
select is((select seq from public.location_latest),2::bigint,'Higher source epoch cannot replace a newer timestamp');
select is(public.ingest_locations((test_helpers.load('device')->>'device_id')::uuid,1,
  jsonb_build_array(test_helpers.sample(8)))->>'stale_source','true','Previous epoch remains rejected after source rotation');
select test_helpers.ingest(9,4.71123,-74.07234,55);
select is((select seq from public.location_latest),9::bigint,'Current epoch with newer timestamp updates latest');

-- Recipient requests a rule; only its subject can consent.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select test_helpers.save('place',to_jsonb(public.upsert_place(null,'Home','home',4.71123,-74.07234,200)));
select test_helpers.save('rule',to_jsonb(public.request_geofence((test_helpers.load('place')#>>'{}')::uuid,
  '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','arrival')));
select is((select status::text from public.geofence_rules),'pending','Recipient request starts pending');
select throws_ok($$select public.respond_geofence((test_helpers.load('rule')#>>'{}')::uuid,true)$$,
  'P0002','rule_not_found','Recipient cannot accept on subject behalf');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.places),1::bigint,'Subject can read place through correctly correlated rule RLS');
select test_helpers.ingest(10,4.71123,-74.07234,50);
select test_helpers.ingest(11,4.71123,-74.07234,45);
reset role;
select is((select count(*) from public.geofence_events),0::bigint,'Pending rule produces no arrival events');
select is((select count(*) from public.notifications where type='geofence_arrival'),0::bigint,'Pending rule produces no arrival notification');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.respond_geofence((test_helpers.load('rule')#>>'{}')::uuid,true)$$,'Subject acceptance activates enum-valued rule');
select test_helpers.ingest(12,4.71123,-74.07234,40);
reset role;
select is((select state::text from public.geofence_states),'ENTER_PENDING','First inside observation needs confirmation');
select is((select count(*) from public.geofence_events),0::bigint,'One inside observation never produces arrival');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.ingest(13,4.71123,-74.07234,35);
reset role;
select is((select state::text from public.geofence_states),'INSIDE','Second inside observation confirms arrival');
select is((select count(*) from public.geofence_events where transition='arrival'),1::bigint,'Exactly one arrival event');
select is((select count(*) from public.notifications where type='geofence_arrival' and recipient_id='00000000-0000-0000-0000-000000000002'),1::bigint,'Only designated recipient notified');
select is((select count(*) from public.notifications where type='geofence_arrival' and recipient_id<>'00000000-0000-0000-0000-000000000002'),0::bigint,'Subject and C receive no arrival notification');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.revoke_geofence((test_helpers.load('rule')#>>'{}')::uuid);
select test_helpers.ingest(14,5,-75,30);
select test_helpers.ingest(15,5,-75,25);
reset role;
select is((select count(*) from public.geofence_events),1::bigint,'Revoked rule produces no further events');

-- Two observations in one upload must count as two, not just the newest.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.save('batch_place',to_jsonb(public.upsert_place(null,'Work','work',4.71123,-74.07234,200)));
select public.request_geofence((test_helpers.load('batch_place')#>>'{}')::uuid,
  '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','both');
select public.ingest_locations((test_helpers.load('device')->>'device_id')::uuid,2,
  jsonb_build_array(test_helpers.sample(17,4.71123,-74.07234,15),test_helpers.sample(16,4.71123,-74.07234,20)));
reset role;
select is((select count(*) from public.geofence_events where place_id=(test_helpers.load('batch_place')#>>'{}')::uuid),1::bigint,'Reversed upload is evaluated chronologically and confirms arrival');
-- Repeated sample ids with changed timestamps must not fabricate confirmation.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.save('dedupe_place',to_jsonb(public.upsert_place(null,'School','school',4.71123,-74.07234,200)));
select public.request_geofence((test_helpers.load('dedupe_place')#>>'{}')::uuid,
  '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','arrival');
select public.ingest_locations((test_helpers.load('device')->>'device_id')::uuid,2,
  jsonb_build_array(test_helpers.sample(18,4.71123,-74.07234,10),test_helpers.sample(18,4.71123,-74.07234,5)));
reset role;
select is((select count(*) from public.geofence_events where place_id=(test_helpers.load('dedupe_place')#>>'{}')::uuid),0::bigint,'Duplicate sample id cannot fabricate second hysteresis observation');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.notifications),0::bigint,'C sees no geofence or request notifications');
select * from finish();
rollback;
