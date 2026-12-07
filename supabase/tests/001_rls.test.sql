begin;
\ir _support/setup.inc
select plan(12);

select is((select count(*) from public.profiles where id::text like '00000000-0000-0000-0000-00000000000_'), 3::bigint, 'Auth trigger creates all profiles');
select is((select count(*) from public.user_settings where user_id::text like '00000000-0000-0000-0000-00000000000_'), 3::bigint, 'Auth trigger creates all settings');
select ok(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 'RLS enabled on every public table');
select ok(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and
    (has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
     or has_any_column_privilege('authenticated', c.oid, 'UPDATE'))), 'No direct client writes, including column grants');
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and not p.prosecdef), 'Public RPCs are SECURITY DEFINER');
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and not ('search_path=""' = any(coalesce(p.proconfig, '{}')))), 'Public RPCs fix an empty search_path');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select test_helpers.save('device_b', public.register_device(repeat('b',64),'ios',null,null,null));
select public.update_settings(true);
select test_helpers.ingest(1);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.location_latest), 0::bigint, 'A cannot directly read B latest location');
select throws_ok($$update public.profiles set display_name='Tampered'$$, '42501', null, 'Direct profile writes rejected');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.profiles where id <> auth.uid()), 0::bigint, 'Unrelated C cannot read A or B profiles');
select is(public.get_visible_people(), '[]'::jsonb, 'Unrelated C cannot view any locations');
set local role anon;
select throws_ok($$select public.get_me()$$, '42501', null, 'Anon cannot execute RPC');
reset role;
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')), 'Anon cannot execute any public RPC');
select * from finish();
rollback;
