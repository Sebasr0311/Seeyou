begin;
\ir _support/setup.inc
select no_plan();
insert into public.relationships(user_a,user_b) values
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select test_helpers.save('trip',to_jsonb(public.start_trip('walking','Home',4.7,-74.07,30,
  array['00000000-0000-0000-0000-000000000002'::uuid])));
select is(public.get_active_trip()->>'state','ACTIVE','Trip starts active');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.notifications where type='trip_started'),1::bigint,'Trip viewer notified on start');
select throws_ok($$select public.end_trip((test_helpers.load('trip')#>>'{}')::uuid,true)$$,'P0002','trip_not_found','Viewer cannot end owner trip');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.notifications),0::bigint,'Non-viewer contact not notified about trip');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.end_trip((test_helpers.load('trip')#>>'{}')::uuid,true);
select is((select state::text from public.trip_sessions),'COMPLETED','Arrived trip completed');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.notifications where type='trip_completed'),1::bigint,'Trip viewer notified on completion');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.set_emergency_contacts(array['00000000-0000-0000-0000-000000000002'::uuid]);
select test_helpers.save('sos',public.trigger_sos(4.71123,-74.07234,5));
select is((test_helpers.load('sos')->>'recipients')::int,1,'SOS targets emergency contacts only');
select is((select count(*) from public.sharing_grants),0::bigint,'SOS requires no location sharing grant');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.notifications where type='sos'),1::bigint,'Emergency contact receives SOS');
select is(public.get_sos((test_helpers.load('sos')->>'id')::uuid)->>'owner_id',
  '00000000-0000-0000-0000-000000000001','Recipient can access SOS');
select ok(abs((public.get_sos((test_helpers.load('sos')->>'id')::uuid)->>'lat')::float8-4.71123)<0.000001,'Recipient gets explicitly authorized SOS point');
select public.ack_sos((test_helpers.load('sos')->>'id')::uuid);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.notifications where type='sos'),0::bigint,'Non-emergency contact C never notified');
select is(public.get_sos((test_helpers.load('sos')->>'id')::uuid),null::jsonb,'C cannot access SOS even as a contact');
select throws_ok($$select public.ack_sos((test_helpers.load('sos')->>'id')::uuid)$$,'P0002','sos_not_found','C cannot acknowledge SOS');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.notifications where type='sos_ack'),1::bigint,'Owner receives recipient acknowledgment');
select public.cancel_sos((test_helpers.load('sos')->>'id')::uuid);
select is(public.get_sos((test_helpers.load('sos')->>'id')::uuid)->>'state','cancelled','Owner can cancel SOS');
select * from finish();
rollback;
