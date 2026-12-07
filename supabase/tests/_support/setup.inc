-- Included inside each test transaction; no test data survives rollback.
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, test_helpers;
create schema test_helpers;
grant usage on schema test_helpers, extensions to authenticated, anon;
create table test_helpers.data (key text primary key, value jsonb not null);
grant select, insert, update, delete on test_helpers.data to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'a@example.test', '{"display_name":"User A"}'),
  ('00000000-0000-0000-0000-000000000002', 'b@example.test', '{"display_name":"User B"}'),
  ('00000000-0000-0000-0000-000000000003', 'c@example.test', '{"display_name":"User C"}');

create function test_helpers.sample(n integer, lat float8 default 4.71123,
  lng float8 default -74.07234, age_seconds integer default 60)
returns jsonb language sql stable as $$
  select jsonb_build_object('sample_id', md5('sample-' || n)::uuid,
    'latitude', lat, 'longitude', lng, 'horizontal_accuracy_m', 5,
    'observed_at', now() - make_interval(secs => age_seconds),
    'sequence', n, 'speed_mps', 8, 'activity', 'IN_VEHICLE',
    'activity_source', 'OS', 'battery_pct', 75);
$$;

create function test_helpers.ingest(n integer, lat float8 default 4.71123,
  lng float8 default -74.07234, age_seconds integer default 60)
returns jsonb language sql as $$
  select public.ingest_locations(d.id, d.source_epoch,
    jsonb_build_array(test_helpers.sample(n, lat, lng, age_seconds)))
  from public.devices d join public.user_settings s on s.active_device_id = d.id
  where s.user_id = auth.uid();
$$;

create function test_helpers.save(k text, v jsonb)
returns void language sql as $$
  insert into test_helpers.data values (k, v)
  on conflict (key) do update set value = excluded.value;
$$;

create function test_helpers.load(k text)
returns jsonb language sql stable as $$ select value from test_helpers.data where key = k; $$;

grant execute on all functions in schema test_helpers to authenticated;
