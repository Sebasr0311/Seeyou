begin;
\ir _support/setup.inc
select no_plan();

-- update_profile: owner can edit their own profile through the RPC.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.update_profile('Ana María', null, 'en') $$, 'Owner updates own profile');
select is((select display_name from public.profiles where id = auth.uid()), 'Ana María', 'Display name saved');
select is((select locale from public.profiles where id = auth.uid()), 'en', 'Locale saved');
select lives_ok($$ select public.update_profile(null, '00000000-0000-0000-0000-000000000001/a.jpg', null) $$,
  'Partial update keeps other fields');
select is((select display_name from public.profiles where id = auth.uid()), 'Ana María', 'Name kept on partial update');
select is((select avatar_path from public.profiles where id = auth.uid()),
  '00000000-0000-0000-0000-000000000001/a.jpg', 'Avatar path saved');
select throws_ok($$ select public.update_profile(null, '00000000-0000-0000-0000-000000000002/x.jpg', null) $$,
  '22023', null, 'Avatar must live in the caller''s own folder');
select throws_ok($$ select public.update_profile(null, null, 'fr') $$, '22023', null, 'Unsupported locale rejected');
select throws_ok($$ select public.update_profile('   ', null, null) $$, '22023', null, 'Blank name rejected');
select lives_ok($$ select public.update_profile(null, '', null) $$, 'Empty avatar path clears the avatar');
select is((select avatar_path from public.profiles where id = auth.uid()), null, 'Avatar cleared');

-- Direct table writes stay closed.
select throws_ok($$ update public.profiles set display_name = 'Hacked' where id = auth.uid() $$,
  '42501', null, 'Direct profile writes are denied');
reset role;
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-000000000002'), 'User B',
  'Cannot edit another profile');

-- Notifications are written in the recipient's language.
update public.profiles set locale = 'es' where id = '00000000-0000-0000-0000-000000000002';
select app.notify('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
  'invitation_accepted', null, 'New contact', 'x accepted your invitation');
select is((select title from public.notifications where recipient_id = '00000000-0000-0000-0000-000000000002'
  order by created_at desc limit 1), 'Nuevo contacto', 'Spanish title for es recipient');
select is((select body from public.notifications where recipient_id = '00000000-0000-0000-0000-000000000002'
  order by created_at desc limit 1), 'Ana María aceptó tu invitación', 'Spanish body uses actor name');

select app.notify('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002',
  'sharing_started', null, 'Location shared with you', 'User B is now sharing their location with you');
select is((select title from public.notifications where recipient_id = '00000000-0000-0000-0000-000000000001'
  order by created_at desc limit 1), 'Location shared with you', 'English kept for en recipient');

select * from finish();
rollback;
