-- Presence: lets viewers tell "offline / phone off" apart from "stationary" or "asleep".
--
-- Each device periodically checks in (public.device_checkin) and promises when it will
-- check in next (next_check_in_at). Presence is derived at read time:
--   location_off  latest state says location services are off or permission is 'none'
--   online        now() <= next_check_in_at + 10 min grace
--   unreachable   overdue, but we are still asking the phone (silent wake ping)
--   offline       overdue AND a wake ping went unanswered for >= 10 min
--                 (devices without a push token cannot be pinged: offline once
--                 overdue for 30 more minutes instead)
--   unknown       no source device or it never checked in
-- Location age plays no role: a stationary phone that keeps checking in is online.

-- -----------------------------------------------------------------------------
-- Schema
-- -----------------------------------------------------------------------------
alter table public.devices
  add column if not exists next_check_in_at timestamptz,
  add column if not exists presence_state   jsonb,
  -- Latest silent wake ping, and the first ping of the current overdue episode.
  add column if not exists ping_sent_at     timestamptz,
  add column if not exists ping_first_at    timestamptz;

-- The outbox also carries silent device pings, which are not inbox notifications.
alter table public.outbox
  alter column notification_id drop not null,
  add column if not exists kind      text not null default 'notification',
  add column if not exists device_id uuid references public.devices (id) on delete cascade;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'outbox_kind_check') then
    alter table public.outbox add constraint outbox_kind_check check (
      (kind = 'notification' and notification_id is not null)
      or (kind = 'checkin' and device_id is not null and notification_id is null));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Check-in
-- -----------------------------------------------------------------------------
create or replace function public.device_checkin(
  p_device_id uuid, p_source_epoch integer, p_state jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  dev public.devices;
  st public.user_settings;
  v_next integer;
  v_state jsonb;
begin
  if p_state is null or jsonb_typeof(p_state) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_state) k
                where k not in ('next_check_in_s', 'battery_pct', 'charging', 'power_saver',
                                'location_permission', 'location_services', 'app_state'))
     or jsonb_typeof(p_state -> 'next_check_in_s') is distinct from 'number'
     or jsonb_typeof(p_state -> 'location_services') is distinct from 'boolean'
     or coalesce(p_state ->> 'location_permission', '') not in ('always', 'foreground', 'none')
     or coalesce(p_state ->> 'app_state', '') not in ('active', 'background')
     or coalesce(jsonb_typeof(p_state -> 'battery_pct'), 'null') not in ('number', 'null')
     or coalesce(jsonb_typeof(p_state -> 'charging'), 'null') not in ('boolean', 'null')
     or coalesce(jsonb_typeof(p_state -> 'power_saver'), 'null') not in ('boolean', 'null')
  then
    raise exception 'invalid_state' using errcode = '22023';
  end if;
  if (p_state ->> 'next_check_in_s')::numeric <> trunc((p_state ->> 'next_check_in_s')::numeric)
     or (p_state ->> 'next_check_in_s')::numeric not between 60 and 7200
     or ((p_state ->> 'battery_pct') is not null and
         ((p_state ->> 'battery_pct')::numeric <> trunc((p_state ->> 'battery_pct')::numeric)
          or (p_state ->> 'battery_pct')::numeric not between 0 and 100))
  then
    raise exception 'invalid_state' using errcode = '22023';
  end if;
  v_next := (p_state ->> 'next_check_in_s')::integer;
  v_state := jsonb_build_object(
    'battery_pct', (p_state ->> 'battery_pct')::smallint,
    'charging', (p_state ->> 'charging')::boolean,
    'power_saver', (p_state ->> 'power_saver')::boolean,
    'location_permission', p_state ->> 'location_permission',
    'location_services', (p_state ->> 'location_services')::boolean,
    'app_state', p_state ->> 'app_state');

  select * into dev from public.devices where id = p_device_id and user_id = uid for update;
  if not found or dev.revoked_at is not null then
    raise exception 'device_revoked' using errcode = 'P0403';
  end if;

  update public.devices set last_seen_at = now(),
    next_check_in_at = now() + make_interval(secs => v_next),
    presence_state = v_state,
    ping_first_at = null
  where id = dev.id;

  select * into st from public.user_settings where user_id = uid;
  return jsonb_build_object(
    'stale_source', st.active_device_id is distinct from dev.id or p_source_epoch <> dev.source_epoch,
    'is_location_source', st.active_device_id is not distinct from dev.id,
    'current_source_epoch', dev.source_epoch,
    'server_time', now());
end;
$$;
revoke all on function public.device_checkin(uuid, integer, jsonb) from public, anon;
grant execute on function public.device_checkin(uuid, integer, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Presence derivation (read time)
-- -----------------------------------------------------------------------------
create or replace function app.presence_of(d public.devices)
returns text language sql stable set search_path = '' as $$
  select case
    when d.id is null or d.revoked_at is not null or d.next_check_in_at is null then 'unknown'
    when (d.presence_state ->> 'location_services') = 'false'
      or (d.presence_state ->> 'location_permission') = 'none' then 'location_off'
    when now() <= d.next_check_in_at + interval '10 minutes' then 'online'
    when d.ping_first_at is not null and d.ping_first_at >= d.last_seen_at
      and d.ping_first_at <= now() - interval '10 minutes' then 'offline'
    when d.push_token is null and now() > d.next_check_in_at + interval '40 minutes' then 'offline'
    else 'unreachable'
  end;
$$;
revoke all on function app.presence_of(public.devices) from public, anon, authenticated;

-- Snapshot for the map: everyone who currently authorizes me (+ presence).
create or replace function public.get_visible_people()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  result jsonb := '[]'::jsonb;
  g public.sharing_grants;
  l public.location_latest;
  p public.profiles;
  d public.devices;
begin
  for g in select * from public.sharing_grants where viewer_id = uid and status = 'active' loop
    if (app.effective_grant(g.owner_id, uid)).id is null then continue; end if;
    select * into p from public.profiles where id = g.owner_id;
    select * into l from public.location_latest where user_id = g.owner_id;
    -- The owner's current location source (presence is only about that phone).
    d := null;
    select dv.* into d from public.devices dv
      join public.user_settings us on us.active_device_id = dv.id
      where us.user_id = g.owner_id and dv.user_id = g.owner_id and dv.revoked_at is null;
    result := result || jsonb_build_array(jsonb_build_object(
      'id', p.id, 'display_name', p.display_name, 'avatar_path', p.avatar_path,
      'avatar_hue', p.avatar_hue, 'expires_at', g.expires_at,
      'location', case when l.user_id is null then null else app.project_location(l, g) end,
      'trip', (select jsonb_build_object('id', t.id, 'state', t.state,
                 'destination_label', t.destination_label,
                 'eta_at', case when g.eta_allowed then t.eta_at end,
                 'mode_label', case when g.activity_allowed then t.mode_label end)
               from public.trip_sessions t join public.trip_viewers tv on tv.trip_id = t.id
               where t.owner_id = g.owner_id and tv.viewer_id = uid and t.state = 'ACTIVE'
                 and t.expires_at > now()
               order by t.start_at desc limit 1),
      'presence', app.presence_of(d),
      'online_at', d.last_seen_at,
      'power_saver', case when g.battery_allowed then (d.presence_state ->> 'power_saver')::boolean end,
      'charging', case when g.battery_allowed then (d.presence_state ->> 'charging')::boolean end
    ));
  end loop;
  return result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Silent wake pings for overdue source devices
-- -----------------------------------------------------------------------------
create or replace function app.ping_overdue_devices()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
  dev record;
begin
  for dev in
    select d.id, d.ping_sent_at, d.ping_first_at, d.last_seen_at
    from public.devices d join public.user_settings us on us.active_device_id = d.id
    where d.revoked_at is null and d.push_token is not null
      and d.next_check_in_at is not null
      and now() > d.next_check_in_at + interval '10 minutes'
      -- Stop asking phones that have been silent for a week.
      and d.last_seen_at > now() - interval '7 days'
      and (d.ping_sent_at is null or d.ping_sent_at < d.last_seen_at
           or d.ping_sent_at < now() - interval '30 minutes')
    for update of d skip locked
  loop
    insert into public.outbox (kind, device_id) values ('checkin', dev.id);
    update public.devices set ping_sent_at = now(),
      -- A new overdue episode starts when the phone checked in after the last ping.
      ping_first_at = case when dev.ping_first_at is null or dev.ping_first_at < dev.last_seen_at
                           then now() else dev.ping_first_at end
    where id = dev.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function app.ping_overdue_devices() from public, anon, authenticated;

-- Per-minute cron path: queue wake pings (only when push delivery is configured, so a
-- ping is never counted as sent when it cannot leave the server), then dispatch.
create or replace function app.trigger_push_dispatch()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform app.ping_overdue_devices();
  if not exists (select 1 from public.outbox where sent_at is null and next_attempt_at <= now()) then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/push-dispatch',
    headers := jsonb_build_object('content-type', 'application/json', 'x-dispatch-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;
revoke all on function app.trigger_push_dispatch() from public, anon, authenticated;
