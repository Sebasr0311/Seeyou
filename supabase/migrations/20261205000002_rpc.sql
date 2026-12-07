-- =============================================================================
-- Seeyou — RPC API (SECURITY DEFINER, fixed search_path, auth.uid() validated)
-- Clients never send their own user id: it always comes from the JWT.
-- =============================================================================

create or replace function app.require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return uid;
end;
$$;

create or replace function app.audit(p_actor uuid, p_action text, p_type text, p_object uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.security_audit (actor_id, action, object_type, object_id)
  values (p_actor, p_action, p_type, p_object);
$$;

-- Push + in-app notification (minimal payload, never coordinates).
create or replace function app.notify(
  p_recipient uuid, p_actor uuid, p_type public.notification_type,
  p_resource uuid, p_title text, p_body text
) returns void language plpgsql security definer set search_path = '' as $$
declare nid uuid;
begin
  insert into public.notifications (recipient_id, actor_id, type, resource_id, title, body)
  values (p_recipient, p_actor, p_type, p_resource, left(p_title, 80), left(p_body, 200))
  returning id into nid;
  insert into public.outbox (notification_id) values (nid);
  perform realtime.send(
    jsonb_build_object('type', p_type, 'id', nid),
    'notification', 'user:' || p_recipient::text, true
  );
end;
$$;

create or replace function app.display_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.profiles where id = p_user), 'Someone');
$$;

-- -----------------------------------------------------------------------------
-- Effective grant: active, not expired, no block, owner not paused.
-- This is the single authorization barrier used by every projection & fanout.
-- -----------------------------------------------------------------------------
create or replace function app.effective_grant(p_owner uuid, p_viewer uuid)
returns public.sharing_grants language sql stable security definer set search_path = '' as $$
  select g.* from public.sharing_grants g
  join public.user_settings s on s.user_id = g.owner_id
  where g.owner_id = p_owner and g.viewer_id = p_viewer
    and g.status = 'active'
    and g.location_scope <> 'none'
    and g.starts_at <= now()
    and (g.expires_at is null or g.expires_at > now())
    and s.sharing_paused = false
    and app.are_connected(p_owner, p_viewer)
    and not app.is_blocked(p_owner, p_viewer)
  limit 1;
$$;

-- Server-side coarsening for approximate scope (~2.2 km grid). The precise
-- point never leaves the database for approximate viewers.
create or replace function app.coarsen(p extensions.geography)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'lat', round((extensions.st_y(p::extensions.geometry) / 0.02)::numeric) * 0.02,
    'lng', round((extensions.st_x(p::extensions.geometry) / 0.02)::numeric) * 0.02
  );
$$;

-- Projection of one owner's latest location for one viewer.
create or replace function app.project_location(l public.location_latest, g public.sharing_grants)
returns jsonb language sql stable set search_path = '' as $$
  select case when g.location_scope = 'precise' then
    jsonb_build_object(
      'scope', 'precise',
      'lat', extensions.st_y(l.point::extensions.geometry),
      'lng', extensions.st_x(l.point::extensions.geometry),
      'accuracy_m', round(l.h_accuracy_m),
      'heading', l.heading,
      'speed_mps', case when g.speed_allowed then l.speed_mps end,
      'activity', case when g.activity_allowed then l.activity end,
      'vehicle', case when g.activity_allowed then l.vehicle end,
      'activity_source', case when g.activity_allowed then l.activity_source end,
      'battery_pct', case when g.battery_allowed then l.battery_pct end,
      'battery_charging', case when g.battery_allowed then l.battery_charging end,
      'observed_at', l.observed_at,
      'epoch', g.epoch
    )
  else
    app.coarsen(l.point) || jsonb_build_object(
      'scope', 'approximate',
      'accuracy_m', 2000,
      'battery_pct', case when g.battery_allowed then l.battery_pct end,
      'observed_at', date_trunc('minute', l.observed_at),
      'epoch', g.epoch
    )
  end;
$$;

-- -----------------------------------------------------------------------------
-- Profile & devices
-- -----------------------------------------------------------------------------
create or replace function public.get_me()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'display_name', p.display_name, 'avatar_path', p.avatar_path,
    'avatar_hue', p.avatar_hue, 'locale', p.locale,
    'settings', jsonb_build_object(
      'sharing_paused', s.sharing_paused, 'history_enabled', s.history_enabled,
      'retention_days', s.retention_days, 'active_device_id', s.active_device_id,
      'units', s.units, 'capture_epoch', s.capture_epoch
    )
  )
  from public.profiles p join public.user_settings s on s.user_id = p.id
  where p.id = app.require_uid();
$$;

create or replace function public.update_settings(
  p_history_enabled boolean default null,
  p_retention_days smallint default null,
  p_units text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  update public.user_settings set
    history_enabled = coalesce(p_history_enabled, history_enabled),
    retention_days  = coalesce(p_retention_days, retention_days),
    units           = coalesce(p_units, units),
    capture_epoch   = case when p_history_enabled is not null and p_history_enabled <> history_enabled
                           then capture_epoch + 1 else capture_epoch end,
    updated_at      = now()
  where user_id = uid;
  if p_history_enabled is false then
    delete from public.location_samples where user_id = uid;
  end if;
end;
$$;

-- Registers this installation. The first device becomes the location source.
create or replace function public.register_device(
  p_installation_hash text, p_platform text, p_model text, p_app_version text, p_push_token text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  dev public.devices;
  active uuid;
begin
  insert into public.devices (user_id, installation_hash, platform, model, app_version, push_token)
  values (uid, p_installation_hash, p_platform, left(p_model, 79), left(p_app_version, 39), p_push_token)
  on conflict (user_id, installation_hash) do update set
    platform = excluded.platform, model = excluded.model, app_version = excluded.app_version,
    push_token = coalesce(excluded.push_token, public.devices.push_token),
    last_seen_at = now(), revoked_at = null
  returning * into dev;

  -- A push token belongs to exactly one installation.
  if p_push_token is not null then
    update public.devices set push_token = null
    where push_token = p_push_token and id <> dev.id;
  end if;

  select active_device_id into active from public.user_settings where user_id = uid;
  if active is null or exists (select 1 from public.devices where id = active and revoked_at is not null) then
    update public.user_settings set active_device_id = dev.id where user_id = uid;
    active := dev.id;
  end if;

  return jsonb_build_object('device_id', dev.id, 'source_epoch', dev.source_epoch,
                            'is_location_source', active = dev.id, 'last_sequence', dev.last_sequence);
end;
$$;

create or replace function public.set_location_source(p_device_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  if not exists (select 1 from public.devices where id = p_device_id and user_id = uid and revoked_at is null) then
    raise exception 'device_not_found' using errcode = 'P0002';
  end if;
  update public.devices set source_epoch = source_epoch + 1 where id = p_device_id;
  update public.user_settings set active_device_id = p_device_id where user_id = uid;
  perform app.audit(uid, 'location_source_changed', 'device', p_device_id);
end;
$$;

create or replace function public.revoke_device(p_device_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  update public.devices set revoked_at = now(), push_token = null, source_epoch = source_epoch + 1
  where id = p_device_id and user_id = uid;
  if not found then raise exception 'device_not_found' using errcode = 'P0002'; end if;
  update public.user_settings set active_device_id = null
  where user_id = uid and active_device_id = p_device_id;
  perform app.audit(uid, 'device_revoked', 'device', p_device_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Invitations (single use, 15 min, hashed, rate limited)
-- -----------------------------------------------------------------------------
-- Alphabet without ambiguous characters (no 0/O, 1/I/L). 10 chars ≈ 49 bits.
create or replace function app.random_code(n int)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(n);
  out text := '';
begin
  for i in 0 .. n - 1 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  return out;
end;
$$;

create or replace function app.hash_code(p_code text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex');
$$;

create or replace function public.create_invitation()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  code text;
  exp timestamptz := now() + interval '15 minutes';
  inv_id uuid;
begin
  if (select count(*) from public.invitations where issuer_id = uid and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
  -- Only one live invitation per user: rotating cancels the previous one.
  update public.invitations set status = 'cancelled'
  where issuer_id = uid and status = 'pending';

  code := app.random_code(10);
  insert into public.invitations (issuer_id, token_hash, expires_at)
  values (uid, app.hash_code(code), exp)
  returning id into inv_id;

  return jsonb_build_object(
    'id', inv_id,
    'code', substr(code, 1, 5) || '-' || substr(code, 6, 5),
    'expires_at', exp
  );
end;
$$;

create or replace function app.check_attempts(uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.invitation_attempts
      where user_id = uid and success = false and attempted_at > now() - interval '15 minutes') >= 10 then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
end;
$$;

create or replace function public.preview_invitation(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  inv public.invitations;
  prof public.profiles;
begin
  perform app.check_attempts(uid);
  select * into inv from public.invitations
  where token_hash = app.hash_code(p_code) and status = 'pending' and expires_at > now();
  if not found or inv.issuer_id = uid or app.is_blocked(inv.issuer_id, uid) then
    insert into public.invitation_attempts (user_id, success) values (uid, false);
    -- Uniform error: never reveal whether a code exists.
    raise exception 'invitation_invalid' using errcode = 'P0001';
  end if;
  select * into prof from public.profiles where id = inv.issuer_id;
  return jsonb_build_object(
    'issuer_id', prof.id, 'display_name', prof.display_name,
    'avatar_path', prof.avatar_path, 'avatar_hue', prof.avatar_hue,
    'expires_at', inv.expires_at,
    'already_connected', app.are_connected(inv.issuer_id, uid)
  );
end;
$$;

-- Atomic + idempotent. Creates the relationship only; sharing is separate (RN-02).
create or replace function public.accept_invitation(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  inv public.invitations;
  rel_id uuid;
begin
  perform app.check_attempts(uid);
  select * into inv from public.invitations
  where token_hash = app.hash_code(p_code)
  for update;

  if not found or inv.issuer_id = uid or app.is_blocked(inv.issuer_id, uid) then
    insert into public.invitation_attempts (user_id, success) values (uid, false);
    raise exception 'invitation_invalid' using errcode = 'P0001';
  end if;

  -- Idempotent replay by the same acceptor.
  if inv.status = 'redeemed' and inv.accepted_by = uid then
    select id into rel_id from public.relationships
    where user_a = least(uid, inv.issuer_id) and user_b = greatest(uid, inv.issuer_id);
    return jsonb_build_object('relationship_id', rel_id, 'contact_id', inv.issuer_id);
  end if;

  if inv.status <> 'pending' or inv.expires_at <= now() then
    insert into public.invitation_attempts (user_id, success) values (uid, false);
    raise exception 'invitation_invalid' using errcode = 'P0001';
  end if;

  update public.invitations set status = 'redeemed', redeemed_at = now(), accepted_by = uid
  where id = inv.id;

  insert into public.relationships (user_a, user_b, state, accepted_at)
  values (least(uid, inv.issuer_id), greatest(uid, inv.issuer_id), 'active', now())
  on conflict (user_a, user_b) do update set state = 'active', accepted_at = now()
  returning id into rel_id;

  -- Never resurrect old permissions after re-linking (spec §07).
  delete from public.sharing_grants
  where (owner_id = uid and viewer_id = inv.issuer_id) or (owner_id = inv.issuer_id and viewer_id = uid);

  insert into public.invitation_attempts (user_id, success) values (uid, true);
  perform app.notify(inv.issuer_id, uid, 'invitation_accepted', rel_id,
    'New contact', app.display_name(uid) || ' accepted your invitation');
  perform app.audit(uid, 'invitation_accepted', 'relationship', rel_id);

  return jsonb_build_object('relationship_id', rel_id, 'contact_id', inv.issuer_id);
end;
$$;

create or replace function public.cancel_invitation(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.invitations set status = 'cancelled'
  where id = p_id and issuer_id = app.require_uid() and status = 'pending';
$$;

-- -----------------------------------------------------------------------------
-- Contacts
-- -----------------------------------------------------------------------------
create or replace function public.list_contacts()
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select app.require_uid() as uid),
  c as (
    select case when r.user_a = me.uid then r.user_b else r.user_a end as contact_id, r.accepted_at
    from public.relationships r, me
    where r.state = 'active' and me.uid in (r.user_a, r.user_b)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'display_name', p.display_name,
    'avatar_path', p.avatar_path,
    'avatar_hue', p.avatar_hue,
    'connected_at', c.accepted_at,
    'outgoing', (select to_jsonb(g) - 'owner_id' - 'viewer_id' from public.sharing_grants g
                 where g.owner_id = me.uid and g.viewer_id = p.id),
    'incoming', (select jsonb_build_object('status', g.status, 'location_scope', g.location_scope,
                                           'expires_at', g.expires_at,
                                           'active', (app.effective_grant(p.id, me.uid)).id is not null)
                 from public.sharing_grants g
                 where g.owner_id = p.id and g.viewer_id = me.uid)
  ) order by p.display_name), '[]'::jsonb)
  from c join public.profiles p on p.id = c.contact_id, me
  where not app.is_blocked(me.uid, p.id);
$$;

create or replace function public.remove_contact(p_contact uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  update public.relationships set state = 'removed'
  where user_a = least(uid, p_contact) and user_b = greatest(uid, p_contact);
  update public.sharing_grants set status = 'revoked', epoch = epoch + 1, updated_at = now()
  where (owner_id = uid and viewer_id = p_contact) or (owner_id = p_contact and viewer_id = uid);
  update public.geofence_rules set status = 'revoked'
  where (subject_id = uid and recipient_id = p_contact) or (subject_id = p_contact and recipient_id = uid);
  delete from public.emergency_contacts
  where (owner_id = uid and recipient_id = p_contact) or (owner_id = p_contact and recipient_id = uid);
  perform realtime.send(jsonb_build_object('owner_id', uid), 'revoked', 'user:' || p_contact::text, true);
  perform realtime.send(jsonb_build_object('owner_id', p_contact), 'revoked', 'user:' || uid::text, true);
  perform app.audit(uid, 'contact_removed', 'user', p_contact);
end;
$$;

create or replace function public.block_user(p_target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  if p_target = uid then raise exception 'invalid_target' using errcode = '22023'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_target) on conflict do nothing;
  perform public.remove_contact(p_target);
  update public.invitations set status = 'cancelled'
  where status = 'pending' and issuer_id in (uid, p_target);
  perform app.audit(uid, 'user_blocked', 'user', p_target);
end;
$$;

create or replace function public.unblock_user(p_target uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker_id = app.require_uid() and blocked_id = p_target;
$$;

create or replace function public.list_blocked()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.blocked_id,
         'display_name', p.display_name, 'blocked_at', b.created_at)), '[]'::jsonb)
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = app.require_uid();
$$;

create or replace function public.report_user(p_target uuid, p_category text, p_details text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  if (select count(*) from public.abuse_reports where reporter_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
  insert into public.abuse_reports (reporter_id, target_id, category, details)
  values (uid, p_target, p_category, left(p_details, 1000));
end;
$$;

-- -----------------------------------------------------------------------------
-- Sharing grants (owner-controlled; each change bumps a monotonic epoch)
-- -----------------------------------------------------------------------------
create or replace function public.set_sharing_grant(
  p_viewer uuid,
  p_scope public.location_scope,
  p_speed boolean,
  p_activity boolean,
  p_battery boolean,
  p_eta boolean,
  p_duration_minutes integer  -- null = until revoked
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  g public.sharing_grants;
  is_new boolean;
begin
  if not app.are_connected(uid, p_viewer) or app.is_blocked(uid, p_viewer) then
    raise exception 'not_connected' using errcode = 'P0403';
  end if;
  if p_duration_minutes is not null and p_duration_minutes not between 15 and 525600 then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  if p_scope = 'none' then
    perform public.revoke_sharing_grant(p_viewer);
    return null;
  end if;

  is_new := not exists (select 1 from public.sharing_grants
                        where owner_id = uid and viewer_id = p_viewer and status = 'active');

  insert into public.sharing_grants as sg (owner_id, viewer_id, location_scope, speed_allowed,
    activity_allowed, battery_allowed, eta_allowed, starts_at, expires_at, status)
  values (uid, p_viewer, p_scope,
    p_speed and p_scope = 'precise', p_activity and p_scope = 'precise', p_battery,
    p_eta and p_scope = 'precise', now(),
    case when p_duration_minutes is null then null else now() + make_interval(mins => p_duration_minutes) end,
    'active')
  on conflict (owner_id, viewer_id) do update set
    location_scope = excluded.location_scope, speed_allowed = excluded.speed_allowed,
    activity_allowed = excluded.activity_allowed, battery_allowed = excluded.battery_allowed,
    eta_allowed = excluded.eta_allowed, starts_at = excluded.starts_at,
    expires_at = excluded.expires_at, status = 'active', epoch = sg.epoch + 1, updated_at = now()
  returning * into g;

  insert into public.consent_receipts (owner_id, grant_id, purpose, action, scope_snapshot)
  values (uid, g.id, 'location_sharing', case when is_new then 'granted' else 'updated' end,
    jsonb_build_object('viewer', p_viewer, 'scope', g.location_scope, 'speed', g.speed_allowed,
      'activity', g.activity_allowed, 'battery', g.battery_allowed, 'eta', g.eta_allowed,
      'expires_at', g.expires_at));

  if is_new then
    perform app.notify(p_viewer, uid, 'sharing_started', g.id,
      'Location shared with you', app.display_name(uid) || ' is now sharing their location with you');
  end if;

  -- Push the fresh projection (or nothing) to the viewer immediately.
  perform app.fanout_to(uid, p_viewer);
  return to_jsonb(g);
end;
$$;

create or replace function public.revoke_sharing_grant(p_viewer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); gid uuid;
begin
  update public.sharing_grants set status = 'revoked', epoch = epoch + 1, updated_at = now()
  where owner_id = uid and viewer_id = p_viewer and status <> 'revoked'
  returning id into gid;
  if gid is not null then
    insert into public.consent_receipts (owner_id, grant_id, purpose, action)
    values (uid, gid, 'location_sharing', 'revoked');
  end if;
  perform realtime.send(jsonb_build_object('owner_id', uid), 'revoked', 'user:' || p_viewer::text, true);
end;
$$;

create or replace function public.set_sharing_paused(p_paused boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); v uuid;
begin
  update public.user_settings set sharing_paused = p_paused,
    capture_epoch = capture_epoch + 1, updated_at = now()
  where user_id = uid;
  insert into public.consent_receipts (owner_id, purpose, action)
  values (uid, 'location_sharing', case when p_paused then 'paused' else 'resumed' end);
  -- Viewers silently lose / regain the marker. No "X paused" notification (spec §16).
  for v in select viewer_id from public.sharing_grants where owner_id = uid and status = 'active' loop
    if p_paused then
      perform realtime.send(jsonb_build_object('owner_id', uid), 'revoked', 'user:' || v::text, true);
    else
      perform app.fanout_to(uid, v);
    end if;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Realtime fanout: per-recipient private topic, authorization re-checked at
-- send time inside the same transaction as the write (no TOCTOU window).
-- -----------------------------------------------------------------------------
create or replace function app.fanout_to(p_owner uuid, p_viewer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare g public.sharing_grants; l public.location_latest;
begin
  g := app.effective_grant(p_owner, p_viewer);
  if g.id is null then return; end if;
  select * into l from public.location_latest where user_id = p_owner;
  if not found then return; end if;
  perform realtime.send(
    jsonb_build_object('owner_id', p_owner, 'location', app.project_location(l, g)),
    'location', 'user:' || p_viewer::text, true);
end;
$$;

create or replace function app.fanout_all(p_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  for v in select viewer_id from public.sharing_grants
           where owner_id = p_owner and status = 'active' loop
    perform app.fanout_to(p_owner, v);
  end loop;
end;
$$;

-- Snapshot for the map: everyone who currently authorizes me.
create or replace function public.get_visible_people()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  result jsonb := '[]'::jsonb;
  g public.sharing_grants;
  l public.location_latest;
  p public.profiles;
begin
  for g in select * from public.sharing_grants where viewer_id = uid and status = 'active' loop
    if (app.effective_grant(g.owner_id, uid)).id is null then continue; end if;
    select * into p from public.profiles where id = g.owner_id;
    select * into l from public.location_latest where user_id = g.owner_id;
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
               order by t.start_at desc limit 1)
    ));
  end loop;
  return result;
end;
$$;

-- Who can see me (privacy dashboard).
create or replace function public.get_my_audience()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'viewer_id', g.viewer_id, 'display_name', p.display_name, 'avatar_hue', p.avatar_hue,
    'avatar_path', p.avatar_path, 'scope', g.location_scope, 'speed', g.speed_allowed,
    'activity', g.activity_allowed, 'battery', g.battery_allowed, 'eta', g.eta_allowed,
    'expires_at', g.expires_at, 'updated_at', g.updated_at
  ) order by p.display_name), '[]'::jsonb)
  from public.sharing_grants g join public.profiles p on p.id = g.viewer_id
  where g.owner_id = app.require_uid() and g.status = 'active'
    and (g.expires_at is null or g.expires_at > now());
$$;

-- -----------------------------------------------------------------------------
-- Location ingestion
-- -----------------------------------------------------------------------------
create or replace function public.ingest_locations(
  p_device_id uuid, p_source_epoch integer, p_samples jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := app.require_uid();
  dev public.devices;
  st public.user_settings;
  s jsonb;
  accepted uuid[] := '{}';
  accepted_samples jsonb := '[]'::jsonb;
  duplicates uuid[] := '{}';
  rejected jsonb := '[]'::jsonb;
  sid uuid;
  lat double precision; lng double precision; acc real; obs timestamptz; seq bigint;
  newest jsonb := null; newest_obs timestamptz := null; newest_seq bigint;
  pt extensions.geography;
  latest_changed boolean := false;
  previous_observed_at timestamptz;
  has_purpose boolean;
begin
  if jsonb_typeof(p_samples) <> 'array' or jsonb_array_length(p_samples) = 0 then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_samples) > 100 then
    raise exception 'batch_too_large' using errcode = 'P0413';
  end if;

  select * into dev from public.devices where id = p_device_id and user_id = uid for update;
  if not found or dev.revoked_at is not null then
    raise exception 'device_revoked' using errcode = 'P0403';
  end if;
  select * into st from public.user_settings where user_id = uid;
  if st.active_device_id is distinct from dev.id or p_source_epoch <> dev.source_epoch then
    return jsonb_build_object('accepted', '[]'::jsonb, 'duplicates', '[]'::jsonb,
      'rejected', '[]'::jsonb, 'stale_source', true, 'current_source_epoch', dev.source_epoch,
      'is_location_source', st.active_device_id = dev.id);
  end if;

  -- Data minimization: only accept samples when a purpose exists.
  has_purpose := st.history_enabled
    or (not st.sharing_paused and exists (select 1 from public.sharing_grants
          where owner_id = uid and status = 'active' and (expires_at is null or expires_at > now())))
    or exists (select 1 from public.trip_sessions where owner_id = uid and state = 'ACTIVE' and expires_at > now())
    or exists (select 1 from public.geofence_rules where subject_id = uid and status = 'active');

  select observed_at into previous_observed_at from public.location_latest where user_id = uid;

  for s in select * from jsonb_array_elements(p_samples) loop
    begin
      sid := (s ->> 'sample_id')::uuid;
      lat := (s ->> 'latitude')::double precision;
      lng := (s ->> 'longitude')::double precision;
      acc := (s ->> 'horizontal_accuracy_m')::real;
      obs := (s ->> 'observed_at')::timestamptz;
      seq := (s ->> 'sequence')::bigint;
    exception when others then
      rejected := rejected || jsonb_build_array(jsonb_build_object('sample_id', s ->> 'sample_id', 'code', 'schema'));
      continue;
    end;

    if sid is null or lat is null or lng is null or acc is null or obs is null or seq is null
       or lat not between -90 and 90 or lng not between -180 and 180 or acc < 0 or acc > 5000 then
      rejected := rejected || jsonb_build_array(jsonb_build_object('sample_id', sid, 'code', 'out_of_range'));
      continue;
    end if;
    if obs > now() + interval '2 minutes' or obs < now() - interval '7 days' then
      rejected := rejected || jsonb_build_array(jsonb_build_object('sample_id', sid, 'code', 'bad_timestamp'));
      continue;
    end if;
    if not has_purpose then
      rejected := rejected || jsonb_build_array(jsonb_build_object('sample_id', sid, 'code', 'no_purpose'));
      continue;
    end if;

    insert into public.ingest_ledger (device_id, sample_id) values (dev.id, sid)
    on conflict do nothing;
    if not found then
      duplicates := duplicates || sid;
      continue;
    end if;

    accepted := accepted || sid;
    accepted_samples := accepted_samples || jsonb_build_array(s);
    pt := extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography;

    if st.history_enabled then
      insert into public.location_samples (user_id, device_id, sample_id, point, accuracy_m,
        speed_mps, activity, observed_at, expires_at)
      values (uid, dev.id, sid, pt, acc, nullif(s ->> 'speed_mps', '')::real,
        coalesce((s ->> 'activity')::public.activity_kind, 'UNKNOWN'), obs,
        now() + make_interval(days => st.retention_days))
      on conflict (device_id, sample_id) do nothing;
    end if;

    if newest_obs is null or obs > newest_obs or (obs = newest_obs and seq > newest_seq) then
      newest := s; newest_obs := obs; newest_seq := seq;
    end if;
  end loop;

  if newest is not null then
    insert into public.location_latest as ll (user_id, device_id, point, h_accuracy_m, speed_mps,
      speed_accuracy_mps, heading, activity, vehicle, activity_source, activity_confidence,
      battery_pct, battery_charging, observed_at, seq, source_epoch)
    values (uid, dev.id,
      extensions.st_setsrid(extensions.st_makepoint((newest ->> 'longitude')::float8, (newest ->> 'latitude')::float8), 4326)::extensions.geography,
      (newest ->> 'horizontal_accuracy_m')::real,
      case when (newest ->> 'speed_mps')::real >= 0 then (newest ->> 'speed_mps')::real end,
      case when (newest ->> 'speed_accuracy_mps')::real >= 0 then (newest ->> 'speed_accuracy_mps')::real end,
      case when (newest ->> 'heading')::real >= 0 and (newest ->> 'heading')::real < 360 then (newest ->> 'heading')::real end,
      coalesce((newest ->> 'activity')::public.activity_kind, 'UNKNOWN'),
      (newest ->> 'vehicle')::public.vehicle_kind,
      coalesce((newest ->> 'activity_source')::public.activity_source, 'UNKNOWN'),
      least(greatest((newest ->> 'activity_confidence')::real, 0), 1),
      case when (newest ->> 'battery_pct')::int between 0 and 100 then (newest ->> 'battery_pct')::smallint end,
      (newest ->> 'charging')::boolean,
      newest_obs, newest_seq, dev.source_epoch)
    on conflict (user_id) do update set
      device_id = excluded.device_id, point = excluded.point, h_accuracy_m = excluded.h_accuracy_m,
      speed_mps = excluded.speed_mps, speed_accuracy_mps = excluded.speed_accuracy_mps,
      heading = excluded.heading, activity = excluded.activity, vehicle = excluded.vehicle,
      activity_source = excluded.activity_source, activity_confidence = excluded.activity_confidence,
      battery_pct = excluded.battery_pct, battery_charging = excluded.battery_charging,
      observed_at = excluded.observed_at, received_at = now(), seq = excluded.seq,
      source_epoch = excluded.source_epoch
    -- Old samples never replace a newer latest position (spec §21.G).
    where ll.observed_at < excluded.observed_at
       or (ll.observed_at = excluded.observed_at and ll.device_id = excluded.device_id
           and ll.source_epoch = excluded.source_epoch and ll.seq < excluded.seq);
    latest_changed := found;

    update public.devices set last_seen_at = now(),
      last_sequence = greatest(last_sequence, newest_seq) where id = dev.id;

    if latest_changed then
      perform app.fanout_all(uid);
      -- Hysteresis counts distinct accepted observations, not upload batches.
      for s in select value from jsonb_array_elements(accepted_samples)
        where previous_observed_at is null or (value ->> 'observed_at')::timestamptz > previous_observed_at
        order by (value ->> 'observed_at')::timestamptz, (value ->> 'sequence')::bigint
      loop
        perform app.evaluate_geofences(uid, (s ->> 'observed_at')::timestamptz,
          (s ->> 'latitude')::float8, (s ->> 'longitude')::float8,
          (s ->> 'horizontal_accuracy_m')::real);
      end loop;
      perform app.advance_trips(uid, (newest ->> 'latitude')::float8, (newest ->> 'longitude')::float8,
        (newest ->> 'horizontal_accuracy_m')::real, nullif(newest ->> 'speed_mps', '')::real);
    end if;
  else
    update public.devices set last_seen_at = now() where id = dev.id;
  end if;

  return jsonb_build_object(
    'accepted', to_jsonb(accepted), 'duplicates', to_jsonb(duplicates), 'rejected', rejected,
    'stale_source', false, 'current_source_epoch', dev.source_epoch, 'is_location_source', true,
    'has_purpose', has_purpose, 'server_time', now(),
    'next_sync_after_ms', case when has_purpose then 5000 else 300000 end
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Geofence evaluation with hysteresis (UNKNOWN/OUTSIDE/ENTER_PENDING/INSIDE/EXIT_PENDING)
-- -----------------------------------------------------------------------------
create or replace function app.evaluate_geofences(
  p_subject uuid, p_obs timestamptz, p_lat float8, p_lng float8, p_acc real
) returns void language plpgsql security definer set search_path = '' as $$
declare
  pl record;
  st public.geofence_states;
  dist float8;
  is_inside boolean; is_outside boolean;
  next_state public.geofence_state;
  transition text;
  delayed boolean := p_obs < now() - interval '5 minutes';
  pt extensions.geography := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  r record;
  dkey text;
begin
  -- Samples less precise than this cannot decide a transition.
  if p_acc > 500 then return; end if;

  for pl in
    select distinct p.id, p.label, p.radius_m, p.center
    from public.places p join public.geofence_rules g on g.place_id = p.id
    where g.subject_id = p_subject and g.status = 'active'
  loop
    dist := extensions.st_distance(pl.center, pt);
    is_inside := dist + least(p_acc, pl.radius_m * 0.5) <= pl.radius_m;
    is_outside := dist - least(p_acc, pl.radius_m * 0.5) > pl.radius_m + 50;

    insert into public.geofence_states (place_id, subject_id) values (pl.id, p_subject)
    on conflict do nothing;
    select * into st from public.geofence_states
    where place_id = pl.id and subject_id = p_subject for update;

    if st.last_sample_at is not null and p_obs <= st.last_sample_at then
      continue; -- out-of-order sample
    end if;

    next_state := st.state; transition := null;
    case st.state
      when 'UNKNOWN' then
        next_state := case when is_inside then 'ENTER_PENDING' when is_outside then 'OUTSIDE' else 'UNKNOWN' end;
      when 'OUTSIDE' then
        if is_inside then next_state := 'ENTER_PENDING'; end if;
      when 'ENTER_PENDING' then
        if is_inside then next_state := 'INSIDE'; transition := 'arrival';
        elsif is_outside then next_state := 'OUTSIDE'; end if;
      when 'INSIDE' then
        if is_outside then next_state := 'EXIT_PENDING'; end if;
      when 'EXIT_PENDING' then
        if is_outside then next_state := 'OUTSIDE'; transition := 'departure';
        elsif is_inside then next_state := 'INSIDE'; end if;
    end case;

    -- Cooldown: no repeated alerts for the same place within 5 minutes.
    if transition is not null and st.last_event_at is not null
       and st.last_event_at > p_obs - interval '5 minutes' then
      transition := null;
    end if;

    update public.geofence_states set state = next_state, last_sample_at = p_obs,
      last_event_at = case when transition is not null then p_obs else last_event_at end
    where place_id = pl.id and subject_id = p_subject;

    if transition is not null then
      dkey := pl.id::text || ':' || p_subject::text || ':' || transition || ':' || extract(epoch from p_obs)::bigint;
      insert into public.geofence_events (place_id, subject_id, transition, occurred_at, delayed, dedupe_key)
      values (pl.id, p_subject, transition, p_obs, delayed, dkey) on conflict (dedupe_key) do nothing;
      if found and not delayed then
        for r in select g.recipient_id from public.geofence_rules g
                 where g.place_id = pl.id and g.subject_id = p_subject and g.status = 'active'
                   and (g.event_type = 'both' or g.event_type::text = transition)
                   and app.are_connected(p_subject, g.recipient_id)
                   and not app.is_blocked(p_subject, g.recipient_id) loop
          perform app.notify(r.recipient_id, p_subject,
            case when transition = 'arrival' then 'geofence_arrival'::public.notification_type
                 else 'geofence_departure'::public.notification_type end,
            pl.id,
            case when transition = 'arrival' then 'Arrived' else 'Left' end,
            app.display_name(p_subject) || case when transition = 'arrival' then ' arrived at ' else ' left ' end || pl.label);
        end loop;
      end if;
    end if;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Places & geofence rules
-- -----------------------------------------------------------------------------
create or replace function public.upsert_place(
  p_id uuid, p_label text, p_icon text, p_lat float8, p_lng float8, p_radius integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); pid uuid;
begin
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_coordinates' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.places where owner_id = uid) >= 20 then
      raise exception 'too_many_places' using errcode = 'P0429';
    end if;
    insert into public.places (owner_id, label, icon, center, radius_m)
    values (uid, trim(p_label), p_icon,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, p_radius)
    returning id into pid;
  else
    update public.places set label = trim(p_label), icon = p_icon, radius_m = p_radius,
      center = extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
    where id = p_id and owner_id = uid returning id into pid;
    if pid is null then raise exception 'place_not_found' using errcode = 'P0002'; end if;
    delete from public.geofence_states where place_id = pid; -- geometry changed: restart hysteresis
  end if;
  return pid;
end;
$$;

create or replace function public.delete_place(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.places where id = p_id and owner_id = app.require_uid();
$$;

create or replace function public.list_places()
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select app.require_uid() as uid)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'label', p.label, 'icon', p.icon, 'radius_m', p.radius_m,
    'lat', extensions.st_y(p.center::extensions.geometry),
    'lng', extensions.st_x(p.center::extensions.geometry),
    'is_owner', p.owner_id = me.uid,
    'rules', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', g.id, 'subject_id', g.subject_id, 'recipient_id', g.recipient_id,
                'requested_by', g.requested_by, 'event_type', g.event_type, 'status', g.status,
                'subject_name', sp.display_name, 'recipient_name', rp.display_name,
                'subject_hue', sp.avatar_hue, 'recipient_hue', rp.avatar_hue)), '[]'::jsonb)
              from public.geofence_rules g
              join public.profiles sp on sp.id = g.subject_id
              join public.profiles rp on rp.id = g.recipient_id
              where g.place_id = p.id and g.status in ('pending', 'active')
                and me.uid in (g.subject_id, g.recipient_id))
  ) order by p.created_at), '[]'::jsonb)
  from public.places p, me
  where p.owner_id = me.uid;
$$;

-- Request: "notify me (recipient) when <subject> arrives/leaves <my place>".
-- If the requester is the subject, the rule is active immediately (self-consent).
create or replace function public.request_geofence(
  p_place uuid, p_subject uuid, p_recipient uuid, p_event public.geofence_event_type
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); rid uuid; st public.geofence_rule_status;
begin
  if not exists (select 1 from public.places where id = p_place and owner_id = uid) then
    raise exception 'place_not_found' using errcode = 'P0002';
  end if;
  if uid not in (p_subject, p_recipient) or p_subject = p_recipient
     or not app.are_connected(p_subject, p_recipient) or app.is_blocked(p_subject, p_recipient) then
    raise exception 'not_allowed' using errcode = 'P0403';
  end if;
  st := case when uid = p_subject then 'active' else 'pending' end;
  insert into public.geofence_rules (place_id, subject_id, recipient_id, requested_by, event_type, status)
  values (p_place, p_subject, p_recipient, uid, p_event, st)
  on conflict (place_id, subject_id, recipient_id) do update set
    event_type = excluded.event_type, requested_by = excluded.requested_by,
    status = case when public.geofence_rules.status = 'active' and excluded.status = 'pending'
                  then 'pending' else excluded.status end
  returning id into rid;
  if st = 'pending' then
    perform app.notify(p_subject, uid, 'geofence_request', rid, 'Place alert request',
      app.display_name(uid) || ' asked to be notified about your arrivals and departures');
  end if;
  return rid;
end;
$$;

create or replace function public.respond_geofence(p_rule uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  update public.geofence_rules set status = case when p_accept then 'active'::public.geofence_rule_status else 'declined'::public.geofence_rule_status end
  where id = p_rule and subject_id = uid and status = 'pending';
  if not found then raise exception 'rule_not_found' using errcode = 'P0002'; end if;
end;
$$;

-- Either side can revoke at any time.
create or replace function public.revoke_geofence(p_rule uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  update public.geofence_rules set status = 'revoked'
  where id = p_rule and uid in (subject_id, recipient_id, requested_by);
  if not found then raise exception 'rule_not_found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.list_geofence_requests()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'place_label', p.label, 'place_icon', p.icon, 'radius_m', p.radius_m,
    'event_type', g.event_type, 'requested_by', g.requested_by, 'requester_name', rp.display_name,
    'requester_hue', rp.avatar_hue, 'created_at', g.created_at)), '[]'::jsonb)
  from public.geofence_rules g
  join public.places p on p.id = g.place_id
  join public.profiles rp on rp.id = g.requested_by
  where g.subject_id = app.require_uid() and g.status = 'pending';
$$;

-- -----------------------------------------------------------------------------
-- Trips (voluntary, time-boxed, explicit audience)
-- -----------------------------------------------------------------------------
create or replace function public.start_trip(
  p_mode_label text, p_destination_label text, p_dest_lat float8, p_dest_lng float8,
  p_duration_minutes integer, p_viewers uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); tid uuid; v uuid;
begin
  if p_duration_minutes not between 5 and 1440 then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  update public.trip_sessions set state = 'CANCELLED', end_at = now()
  where owner_id = uid and state = 'ACTIVE';

  insert into public.trip_sessions (owner_id, mode_label, mode, state, destination, destination_label, expires_at)
  values (uid, coalesce(p_mode_label, 'unspecified'),
    case p_mode_label when 'car' then 'CAR'::public.vehicle_kind when 'motorcycle' then 'MOTORCYCLE'::public.vehicle_kind
                      when 'bus' then 'BUS'::public.vehicle_kind else null end,
    'ACTIVE',
    case when p_dest_lat is not null and p_dest_lng is not null
         then extensions.st_setsrid(extensions.st_makepoint(p_dest_lng, p_dest_lat), 4326)::extensions.geography end,
    left(p_destination_label, 80), now() + make_interval(mins => p_duration_minutes))
  returning id into tid;

  foreach v in array coalesce(p_viewers, '{}') loop
    if app.are_connected(uid, v) and not app.is_blocked(uid, v) then
      insert into public.trip_viewers (trip_id, viewer_id) values (tid, v) on conflict do nothing;
      perform app.notify(v, uid, 'trip_started', tid, 'Trip started',
        app.display_name(uid) || ' started a trip' ||
        coalesce(' to ' || nullif(left(p_destination_label, 40), ''), ''));
    end if;
  end loop;
  return tid;
end;
$$;

-- Advance active trip: distance, naive ETA, arrival suggestion near destination.
create or replace function app.advance_trips(p_owner uuid, p_lat float8, p_lng float8, p_acc real, p_speed real)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.trip_sessions;
  pt extensions.geography := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  step float8; remaining float8; eff_speed float8;
begin
  update public.trip_sessions set state = 'EXPIRED', end_at = expires_at
  where owner_id = p_owner and state = 'ACTIVE' and expires_at <= now();

  select * into t from public.trip_sessions
  where owner_id = p_owner and state in ('ACTIVE', 'ARRIVAL_SUGGESTED') for update;
  if not found or p_acc > 100 then return; end if;

  step := case when t.last_point is null then 0 else extensions.st_distance(t.last_point, pt) end;
  -- Ignore jitter smaller than the measurement uncertainty.
  if t.last_point is not null and step < greatest(p_acc, 10) then return; end if;

  if t.destination is not null then
    remaining := extensions.st_distance(pt, t.destination);
    eff_speed := greatest(coalesce(p_speed, 0), case t.mode_label when 'walking' then 1.3 when 'bicycle' then 4.5 else 8.0 end);
  end if;

  update public.trip_sessions set
    distance_m = distance_m + step,
    last_point = pt,
    eta_at = case when remaining is not null then now() + make_interval(secs => (remaining * 1.3) / eff_speed) end,
    state = case when remaining is not null and remaining < 150 then 'ARRIVAL_SUGGESTED'::public.trip_state else state end
  where id = t.id;
end;
$$;

create or replace function public.end_trip(p_trip uuid, p_arrived boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); v uuid;
begin
  update public.trip_sessions set state = case when p_arrived then 'COMPLETED'::public.trip_state else 'CANCELLED'::public.trip_state end,
    end_at = now()
  where id = p_trip and owner_id = uid and state in ('ACTIVE', 'ARRIVAL_SUGGESTED');
  if not found then raise exception 'trip_not_found' using errcode = 'P0002'; end if;
  if p_arrived then
    for v in select viewer_id from public.trip_viewers where trip_id = p_trip loop
      perform app.notify(v, uid, 'trip_completed', p_trip, 'Arrived safely',
        app.display_name(uid) || ' arrived safely');
    end loop;
  end if;
end;
$$;

create or replace function public.get_active_trip()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'state', t.state, 'mode_label', t.mode_label, 'destination_label', t.destination_label,
    'dest_lat', extensions.st_y(t.destination::extensions.geometry),
    'dest_lng', extensions.st_x(t.destination::extensions.geometry),
    'start_at', t.start_at, 'expires_at', t.expires_at, 'distance_m', t.distance_m, 'eta_at', t.eta_at,
    'viewers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'display_name', p.display_name,
                  'avatar_hue', p.avatar_hue)), '[]'::jsonb)
                from public.trip_viewers tv join public.profiles p on p.id = tv.viewer_id
                where tv.trip_id = t.id))
  from public.trip_sessions t
  where t.owner_id = app.require_uid() and t.state in ('ACTIVE', 'ARRIVAL_SUGGESTED') and t.expires_at > now()
  order by t.start_at desc limit 1;
$$;

create or replace function public.list_trips(p_limit integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x ->> 'start_at') desc), '[]'::jsonb) from (
    select jsonb_build_object('id', t.id, 'state', t.state, 'mode_label', t.mode_label,
      'destination_label', t.destination_label, 'start_at', t.start_at, 'end_at', t.end_at,
      'distance_m', t.distance_m) as x
    from public.trip_sessions t
    where t.owner_id = app.require_uid()
    order by t.start_at desc limit least(p_limit, 100)
  ) s;
$$;

-- -----------------------------------------------------------------------------
-- History (own only)
-- -----------------------------------------------------------------------------
create or replace function public.get_my_history(p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'lat', extensions.st_y(s.point::extensions.geometry),
    'lng', extensions.st_x(s.point::extensions.geometry),
    'accuracy_m', s.accuracy_m, 'speed_mps', s.speed_mps, 'activity', s.activity,
    'observed_at', s.observed_at) order by s.observed_at), '[]'::jsonb)
  from public.location_samples s
  where s.user_id = app.require_uid() and s.observed_at between p_from and p_to
    and p_to - p_from <= interval '2 days';
$$;

create or replace function public.delete_my_history()
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  delete from public.location_samples where user_id = uid;
  delete from public.trip_sessions where owner_id = uid and state not in ('ACTIVE', 'ARRIVAL_SUGGESTED');
  delete from public.geofence_events where subject_id = uid;
  perform app.audit(uid, 'history_deleted', null, null);
end;
$$;

-- -----------------------------------------------------------------------------
-- Circles (groups). Membership never grants location by itself.
-- -----------------------------------------------------------------------------
create or replace function public.create_circle(p_name text, p_emoji text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); cid uuid; m uuid;
begin
  if (select count(*) from public.circle_members where user_id = uid) >= 20 then
    raise exception 'too_many_circles' using errcode = 'P0429';
  end if;
  insert into public.circles (creator_id, name, emoji) values (uid, trim(p_name), coalesce(p_emoji, '👥'))
  returning id into cid;
  insert into public.circle_members (circle_id, user_id, role) values (cid, uid, 'admin');
  foreach m in array coalesce(p_members, '{}') loop
    if app.are_connected(uid, m) and not app.is_blocked(uid, m) then
      insert into public.circle_members (circle_id, user_id) values (cid, m) on conflict do nothing;
    end if;
  end loop;
  return cid;
end;
$$;

create or replace function public.add_circle_member(p_circle uuid, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  if not exists (select 1 from public.circle_members where circle_id = p_circle and user_id = uid and role = 'admin')
     or not app.are_connected(uid, p_member) or app.is_blocked(uid, p_member) then
    raise exception 'not_allowed' using errcode = 'P0403';
  end if;
  insert into public.circle_members (circle_id, user_id) values (p_circle, p_member) on conflict do nothing;
end;
$$;

create or replace function public.leave_circle(p_circle uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  delete from public.circle_members where circle_id = p_circle and user_id = uid;
  -- Promote someone if the last admin left; delete empty circles.
  if not exists (select 1 from public.circle_members where circle_id = p_circle and role = 'admin') then
    update public.circle_members set role = 'admin'
    where circle_id = p_circle and user_id = (select user_id from public.circle_members
      where circle_id = p_circle order by joined_at limit 1);
  end if;
  delete from public.circles c where c.id = p_circle
    and not exists (select 1 from public.circle_members m where m.circle_id = c.id);
end;
$$;

create or replace function public.list_circles()
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select app.require_uid() as uid)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'emoji', c.emoji,
    'is_admin', mine.role = 'admin',
    'members', (select jsonb_agg(jsonb_build_object('id', p.id, 'display_name', p.display_name,
                  'avatar_hue', p.avatar_hue, 'avatar_path', p.avatar_path, 'role', m.role)
                  order by p.display_name)
                from public.circle_members m join public.profiles p on p.id = m.user_id
                where m.circle_id = c.id and not app.is_blocked(me.uid, m.user_id))
  ) order by c.created_at), '[]'::jsonb)
  from public.circles c
  join public.circle_members mine on mine.circle_id = c.id, me
  where mine.user_id = me.uid;
$$;

-- -----------------------------------------------------------------------------
-- SOS (voluntary; not an emergency service)
-- -----------------------------------------------------------------------------
create or replace function public.set_emergency_contacts(p_contacts uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); c uuid;
begin
  delete from public.emergency_contacts where owner_id = uid;
  foreach c in array coalesce(p_contacts, '{}') loop
    if app.are_connected(uid, c) and not app.is_blocked(uid, c) then
      insert into public.emergency_contacts (owner_id, recipient_id) values (uid, c) on conflict do nothing;
    end if;
  end loop;
end;
$$;

create or replace function public.trigger_sos(p_lat float8, p_lng float8, p_acc real)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); sid uuid; r uuid; n int := 0;
begin
  if (select count(*) from public.sos_sessions where owner_id = uid and started_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
  update public.sos_sessions set state = 'cancelled', ended_at = now() where owner_id = uid and state = 'active';
  insert into public.sos_sessions (owner_id, point, accuracy_m)
  values (uid,
    case when p_lat between -90 and 90 and p_lng between -180 and 180
         then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end,
    p_acc)
  returning id into sid;
  for r in select recipient_id from public.emergency_contacts where owner_id = uid loop
    if app.are_connected(uid, r) and not app.is_blocked(uid, r) then
      insert into public.sos_recipients (sos_id, recipient_id, delivery_state) values (sid, r, 'queued');
      perform app.notify(r, uid, 'sos', sid, 'SOS alert', app.display_name(uid) || ' needs help. Open to see their location.');
      n := n + 1;
    end if;
  end loop;
  perform app.audit(uid, 'sos_triggered', 'sos', sid);
  return jsonb_build_object('id', sid, 'recipients', n);
end;
$$;

create or replace function public.cancel_sos(p_sos uuid)
returns void language sql security definer set search_path = '' as $$
  update public.sos_sessions set state = 'cancelled', ended_at = now()
  where id = p_sos and owner_id = app.require_uid() and state = 'active';
$$;

create or replace function public.ack_sos(p_sos uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid(); owner uuid;
begin
  update public.sos_recipients set delivery_state = 'acknowledged', acknowledged_at = now()
  where sos_id = p_sos and recipient_id = uid;
  if not found then raise exception 'sos_not_found' using errcode = 'P0002'; end if;
  select owner_id into owner from public.sos_sessions where id = p_sos;
  perform app.notify(owner, uid, 'sos_ack', p_sos, 'SOS seen', app.display_name(uid) || ' saw your SOS alert');
end;
$$;

-- SOS view for a recipient: includes the SOS point even without a sharing grant,
-- because the owner explicitly pre-authorized emergency contacts.
create or replace function public.get_sos(p_sos uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'state', case when s.expires_at <= now() and s.state = 'active' then 'expired'::public.sos_state else s.state end,
    'owner_id', s.owner_id, 'owner_name', p.display_name, 'owner_hue', p.avatar_hue,
    'lat', extensions.st_y(s.point::extensions.geometry), 'lng', extensions.st_x(s.point::extensions.geometry),
    'accuracy_m', s.accuracy_m, 'started_at', s.started_at,
    'recipients', (select jsonb_agg(jsonb_build_object('id', rp.id, 'display_name', rp.display_name,
                     'delivery_state', r.delivery_state, 'acknowledged_at', r.acknowledged_at))
                   from public.sos_recipients r join public.profiles rp on rp.id = r.recipient_id
                   where r.sos_id = s.id))
  from public.sos_sessions s join public.profiles p on p.id = s.owner_id
  where s.id = p_sos and (s.owner_id = app.require_uid()
    or exists (select 1 from public.sos_recipients r where r.sos_id = s.id and r.recipient_id = app.require_uid()));
$$;

-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------
create or replace function public.list_notifications(p_limit integer default 50)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]'::jsonb) from (
    select jsonb_build_object('id', n.id, 'type', n.type, 'title', n.title, 'body', n.body,
      'resource_id', n.resource_id, 'actor_id', n.actor_id, 'actor_hue', p.avatar_hue,
      'read_at', n.read_at, 'created_at', n.created_at) as x
    from public.notifications n left join public.profiles p on p.id = n.actor_id
    where n.recipient_id = app.require_uid() and n.expires_at > now()
    order by n.created_at desc limit least(p_limit, 100)
  ) s;
$$;

create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
  where recipient_id = app.require_uid() and read_at is null;
$$;

-- -----------------------------------------------------------------------------
-- Account
-- -----------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select app.require_uid() as uid)
  select jsonb_build_object(
    'profile', public.get_me(),
    'contacts', public.list_contacts(),
    'audience', public.get_my_audience(),
    'places', public.list_places(),
    'trips', public.list_trips(100),
    'history', (select coalesce(jsonb_agg(jsonb_build_object(
        'lat', extensions.st_y(s.point::extensions.geometry), 'lng', extensions.st_x(s.point::extensions.geometry),
        'accuracy_m', s.accuracy_m, 'observed_at', s.observed_at) order by s.observed_at), '[]'::jsonb)
      from public.location_samples s, me where s.user_id = me.uid),
    'consents', (select coalesce(jsonb_agg(to_jsonb(c) - 'owner_id' order by c.occurred_at), '[]'::jsonb)
      from public.consent_receipts c, me where c.owner_id = me.uid),
    'exported_at', now()
  );
$$;

-- -----------------------------------------------------------------------------
-- Maintenance (retention). Scheduled via pg_cron when available.
-- -----------------------------------------------------------------------------
create or replace function app.run_maintenance()
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.sharing_grants set status = 'expired', epoch = epoch + 1
  where status = 'active' and expires_at is not null and expires_at <= now();
  update public.invitations set status = 'expired' where status = 'pending' and expires_at <= now();
  delete from public.invitations where created_at < now() - interval '7 days';
  delete from public.invitation_attempts where attempted_at < now() - interval '1 day';
  delete from public.ingest_ledger where received_at < now() - interval '8 days';
  delete from public.location_samples where expires_at <= now();
  delete from public.location_latest where received_at < now() - interval '24 hours'
    and not exists (select 1 from public.sharing_grants g where g.owner_id = user_id and g.status = 'active');
  update public.trip_sessions set state = 'EXPIRED', end_at = expires_at
  where state in ('ACTIVE', 'ARRIVAL_SUGGESTED') and expires_at <= now();
  update public.sos_sessions set state = 'expired', ended_at = expires_at
  where state = 'active' and expires_at <= now();
  delete from public.notifications where expires_at <= now();
  delete from public.outbox where sent_at < now() - interval '2 days';
  delete from public.security_audit where occurred_at < now() - interval '180 days';
end;
$$;

-- -----------------------------------------------------------------------------
-- Realtime authorization: a user may only join their own private topic.
-- -----------------------------------------------------------------------------
create policy realtime_own_topic on realtime.messages for select to authenticated
  using (realtime.topic() = 'user:' || (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- Privileges: expose only the public RPCs to authenticated users.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema app from public, anon, authenticated;
grant execute on function app.are_connected(uuid, uuid), app.is_blocked(uuid, uuid), app.shares_circle(uuid, uuid) to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
