-- =============================================================================
-- Seeyou — core schema
-- Privacy-first location sharing. Every table has RLS enabled. Location data is
-- never exposed through direct SELECT: viewers read server-side projections.
-- =============================================================================

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;          -- private helpers, not exposed by PostgREST
revoke all on schema app from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.location_scope   as enum ('none', 'approximate', 'precise');
create type public.grant_status     as enum ('active', 'paused', 'expired', 'revoked');
create type public.relationship_state as enum ('active', 'removed');
create type public.activity_kind    as enum ('UNKNOWN', 'STILL', 'WALKING', 'RUNNING', 'CYCLING', 'IN_VEHICLE', 'OTHER');
create type public.vehicle_kind     as enum ('CAR', 'MOTORCYCLE', 'BUS', 'OTHER_VEHICLE', 'UNKNOWN_VEHICLE');
create type public.activity_source  as enum ('OS', 'MODEL', 'USER', 'UNKNOWN');
create type public.trip_state       as enum ('ACTIVE', 'ARRIVAL_SUGGESTED', 'COMPLETED', 'CANCELLED', 'EXPIRED');
create type public.geofence_event_type as enum ('arrival', 'departure', 'both');
create type public.geofence_rule_status as enum ('pending', 'active', 'declined', 'revoked');
create type public.geofence_state   as enum ('UNKNOWN', 'OUTSIDE', 'ENTER_PENDING', 'INSIDE', 'EXIT_PENDING');
create type public.sos_state        as enum ('active', 'cancelled', 'resolved', 'expired');
create type public.notification_type as enum (
  'invitation_accepted', 'sharing_started', 'geofence_request', 'geofence_arrival',
  'geofence_departure', 'trip_started', 'trip_completed', 'sos', 'sos_ack', 'account_security'
);

-- -----------------------------------------------------------------------------
-- Identity
-- -----------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  avatar_path   text check (avatar_path is null or char_length(avatar_path) < 300),
  avatar_hue    smallint not null default (floor(random() * 360))::smallint check (avatar_hue between 0 and 359),
  locale        text not null default 'es',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.user_settings (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  sharing_paused     boolean not null default false,
  history_enabled    boolean not null default false,
  retention_days     smallint not null default 7 check (retention_days in (1, 7, 30)),
  active_device_id   uuid,
  units              text not null default 'metric' check (units in ('metric', 'imperial')),
  consent_version    text,
  capture_epoch      integer not null default 1,
  updated_at         timestamptz not null default now()
);

create table public.devices (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  installation_hash  text not null check (char_length(installation_hash) = 64),
  platform           text not null check (platform in ('ios', 'android', 'web')),
  model              text check (char_length(model) < 80),
  app_version        text check (char_length(app_version) < 40),
  push_token         text check (char_length(push_token) < 300),
  last_seen_at       timestamptz not null default now(),
  revoked_at         timestamptz,
  source_epoch       integer not null default 1,
  last_sequence      bigint not null default 0,
  created_at         timestamptz not null default now(),
  unique (user_id, installation_hash)
);

alter table public.user_settings
  add constraint user_settings_active_device_fk foreign key (active_device_id)
  references public.devices (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Social graph
-- -----------------------------------------------------------------------------
create table public.relationships (
  id          uuid primary key default gen_random_uuid(),
  user_a      uuid not null references auth.users (id) on delete cascade,
  user_b      uuid not null references auth.users (id) on delete cascade,
  state       public.relationship_state not null default 'active',
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  constraint relationships_canonical check (user_a < user_b),
  unique (user_a, user_b)
);
create index relationships_user_b_idx on public.relationships (user_b);

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  issuer_id    uuid not null references auth.users (id) on delete cascade,
  token_hash   text not null unique,
  expires_at   timestamptz not null,
  redeemed_at  timestamptz,
  accepted_by  uuid references auth.users (id) on delete set null,
  status       text not null default 'pending' check (status in ('pending', 'redeemed', 'cancelled', 'expired')),
  created_at   timestamptz not null default now(),
  check (expires_at > created_at)
);
create index invitations_issuer_idx on public.invitations (issuer_id, created_at desc);

create table public.invitation_attempts (
  user_id      uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  success      boolean not null
);
create index invitation_attempts_idx on public.invitation_attempts (user_id, attempted_at desc);

create table public.blocks (
  blocker_id  uuid not null references auth.users (id) on delete cascade,
  blocked_id  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.circles (
  id          uuid primary key default gen_random_uuid(),
  creator_id  uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  emoji       text not null default '👥' check (char_length(emoji) <= 8),
  created_at  timestamptz not null default now()
);

create table public.circle_members (
  circle_id  uuid not null references public.circles (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'member' check (role in ('admin', 'member')),
  joined_at  timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index circle_members_user_idx on public.circle_members (user_id);

-- -----------------------------------------------------------------------------
-- Consent
-- -----------------------------------------------------------------------------
create table public.sharing_grants (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users (id) on delete cascade,
  viewer_id           uuid not null references auth.users (id) on delete cascade,
  location_scope      public.location_scope not null default 'precise',
  speed_allowed       boolean not null default false,
  activity_allowed    boolean not null default false,
  battery_allowed     boolean not null default false,
  eta_allowed         boolean not null default false,
  history_allowed     boolean not null default false,
  starts_at           timestamptz not null default now(),
  expires_at          timestamptz,
  status              public.grant_status not null default 'active',
  epoch               integer not null default 1,
  updated_at          timestamptz not null default now(),
  check (owner_id <> viewer_id),
  check (expires_at is null or expires_at > starts_at),
  unique (owner_id, viewer_id)
);
create index sharing_grants_viewer_idx on public.sharing_grants (viewer_id, status);

create table public.consent_receipts (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade,
  grant_id        uuid,
  purpose         text not null,
  policy_version  text not null default '2026-12',
  action          text not null check (action in ('granted', 'updated', 'revoked', 'paused', 'resumed')),
  scope_snapshot  jsonb not null default '{}'::jsonb,   -- never contains coordinates
  occurred_at     timestamptz not null default now()
);
create index consent_receipts_owner_idx on public.consent_receipts (owner_id, occurred_at desc);

-- -----------------------------------------------------------------------------
-- Location (private)
-- -----------------------------------------------------------------------------
create table public.location_latest (
  user_id              uuid primary key references auth.users (id) on delete cascade,
  device_id            uuid not null references public.devices (id) on delete cascade,
  point                extensions.geography(point, 4326) not null,
  h_accuracy_m         real not null check (h_accuracy_m >= 0),
  speed_mps            real check (speed_mps is null or speed_mps >= 0),
  speed_accuracy_mps   real check (speed_accuracy_mps is null or speed_accuracy_mps >= 0),
  heading              real check (heading is null or (heading >= 0 and heading < 360)),
  activity             public.activity_kind not null default 'UNKNOWN',
  vehicle              public.vehicle_kind,
  activity_source      public.activity_source not null default 'UNKNOWN',
  activity_confidence  real check (activity_confidence is null or activity_confidence between 0 and 1),
  battery_pct          smallint check (battery_pct is null or battery_pct between 0 and 100),
  battery_charging     boolean,
  observed_at          timestamptz not null,
  received_at          timestamptz not null default now(),
  seq                  bigint not null,
  source_epoch         integer not null
);

create table public.location_samples (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  device_id    uuid not null references public.devices (id) on delete cascade,
  sample_id    uuid not null,
  point        extensions.geography(point, 4326) not null,
  accuracy_m   real not null,
  speed_mps    real,
  activity     public.activity_kind not null default 'UNKNOWN',
  observed_at  timestamptz not null,
  received_at  timestamptz not null default now(),
  expires_at   timestamptz not null,
  trip_id      uuid,
  unique (device_id, sample_id)
);
create index location_samples_user_time_idx on public.location_samples (user_id, observed_at desc);
create index location_samples_expiry_idx on public.location_samples (expires_at);

-- Ingestion ledger: idempotency even when history is disabled (short TTL).
create table public.ingest_ledger (
  device_id    uuid not null,
  sample_id    uuid not null,
  received_at  timestamptz not null default now(),
  primary key (device_id, sample_id)
);
create index ingest_ledger_received_idx on public.ingest_ledger (received_at);

-- -----------------------------------------------------------------------------
-- Trips
-- -----------------------------------------------------------------------------
create table public.trip_sessions (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references auth.users (id) on delete cascade,
  mode              public.vehicle_kind,
  mode_label        text check (mode_label in ('car', 'motorcycle', 'bus', 'bicycle', 'walking', 'unspecified')),
  state             public.trip_state not null default 'ACTIVE',
  destination       extensions.geography(point, 4326),
  destination_label text check (char_length(destination_label) <= 80),
  start_at          timestamptz not null default now(),
  end_at            timestamptz,
  expires_at        timestamptz not null,
  distance_m        real not null default 0,
  last_point        extensions.geography(point, 4326),
  eta_at            timestamptz,
  check (expires_at > start_at)
);
create index trip_sessions_owner_idx on public.trip_sessions (owner_id, start_at desc);

create table public.trip_viewers (
  trip_id    uuid not null references public.trip_sessions (id) on delete cascade,
  viewer_id  uuid not null references auth.users (id) on delete cascade,
  primary key (trip_id, viewer_id)
);
create index trip_viewers_viewer_idx on public.trip_viewers (viewer_id);

-- -----------------------------------------------------------------------------
-- Places & geofences
-- -----------------------------------------------------------------------------
create table public.places (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 40),
  icon        text not null default 'pin' check (icon in ('home', 'work', 'school', 'gym', 'cafe', 'park', 'heart', 'pin')),
  center      extensions.geography(point, 4326) not null,
  radius_m    integer not null check (radius_m between 100 and 1000),
  created_at  timestamptz not null default now()
);
create index places_owner_idx on public.places (owner_id);
create index places_center_gix on public.places using gist (center);

-- A rule notifies `recipient` about `subject` movements at `place`.
-- It only becomes active once the subject (owner of the movement) accepts.
create table public.geofence_rules (
  id            uuid primary key default gen_random_uuid(),
  place_id      uuid not null references public.places (id) on delete cascade,
  subject_id    uuid not null references auth.users (id) on delete cascade,
  recipient_id  uuid not null references auth.users (id) on delete cascade,
  requested_by  uuid not null references auth.users (id) on delete cascade,
  event_type    public.geofence_event_type not null default 'both',
  status        public.geofence_rule_status not null default 'pending',
  created_at    timestamptz not null default now(),
  check (subject_id <> recipient_id),
  unique (place_id, subject_id, recipient_id)
);
create index geofence_rules_subject_idx on public.geofence_rules (subject_id, status);
create index geofence_rules_recipient_idx on public.geofence_rules (recipient_id, status);

create table public.geofence_states (
  place_id        uuid not null references public.places (id) on delete cascade,
  subject_id      uuid not null references auth.users (id) on delete cascade,
  state           public.geofence_state not null default 'UNKNOWN',
  last_sample_at  timestamptz,
  last_event_at   timestamptz,
  primary key (place_id, subject_id)
);

create table public.geofence_events (
  id           uuid primary key default gen_random_uuid(),
  place_id     uuid not null references public.places (id) on delete cascade,
  subject_id   uuid not null references auth.users (id) on delete cascade,
  transition   text not null check (transition in ('arrival', 'departure')),
  occurred_at  timestamptz not null,
  delayed      boolean not null default false,
  dedupe_key   text not null unique
);
create index geofence_events_subject_idx on public.geofence_events (subject_id, occurred_at desc);

-- -----------------------------------------------------------------------------
-- Safety
-- -----------------------------------------------------------------------------
create table public.emergency_contacts (
  owner_id      uuid not null references auth.users (id) on delete cascade,
  recipient_id  uuid not null references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (owner_id, recipient_id),
  check (owner_id <> recipient_id)
);

create table public.sos_sessions (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  state         public.sos_state not null default 'active',
  point         extensions.geography(point, 4326),
  accuracy_m    real,
  started_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '2 hours',
  ended_at      timestamptz
);
create index sos_sessions_owner_idx on public.sos_sessions (owner_id, started_at desc);

create table public.sos_recipients (
  sos_id          uuid not null references public.sos_sessions (id) on delete cascade,
  recipient_id    uuid not null references auth.users (id) on delete cascade,
  delivery_state  text not null default 'queued' check (delivery_state in ('queued', 'submitted', 'acknowledged', 'failed')),
  acknowledged_at timestamptz,
  primary key (sos_id, recipient_id)
);
create index sos_recipients_recipient_idx on public.sos_recipients (recipient_id);

-- -----------------------------------------------------------------------------
-- Delivery
-- -----------------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references auth.users (id) on delete cascade,
  actor_id      uuid references auth.users (id) on delete cascade,
  type          public.notification_type not null,
  resource_id   uuid,
  title         text not null check (char_length(title) <= 80),
  body          text not null check (char_length(body) <= 200),
  read_at       timestamptz,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 days'
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create table public.outbox (
  id               bigint generated always as identity primary key,
  notification_id  uuid not null references public.notifications (id) on delete cascade,
  attempts         smallint not null default 0,
  next_attempt_at  timestamptz not null default now(),
  sent_at          timestamptz,
  last_error       text
);
create index outbox_pending_idx on public.outbox (next_attempt_at) where sent_at is null;

-- -----------------------------------------------------------------------------
-- Operations / privacy
-- -----------------------------------------------------------------------------
create table public.abuse_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references auth.users (id) on delete cascade,
  target_id    uuid not null references auth.users (id) on delete cascade,
  category     text not null check (category in ('harassment', 'stalking', 'impersonation', 'spam', 'other')),
  details      text check (char_length(details) <= 1000),
  status       text not null default 'open' check (status in ('open', 'reviewing', 'closed')),
  created_at   timestamptz not null default now()
);

create table public.security_audit (
  id           bigint generated always as identity primary key,
  actor_id     uuid,
  action       text not null,
  object_type  text,
  object_id    uuid,
  result       text not null default 'ok',
  occurred_at  timestamptz not null default now()
);
create index security_audit_actor_idx on public.security_audit (actor_id, occurred_at desc);

-- -----------------------------------------------------------------------------
-- Row level security: enabled everywhere. Writes go through SECURITY DEFINER
-- RPCs that validate auth.uid() and state transitions; no direct client writes.
-- -----------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.user_settings       enable row level security;
alter table public.devices             enable row level security;
alter table public.relationships       enable row level security;
alter table public.invitations         enable row level security;
alter table public.invitation_attempts enable row level security;
alter table public.blocks              enable row level security;
alter table public.circles             enable row level security;
alter table public.circle_members      enable row level security;
alter table public.sharing_grants      enable row level security;
alter table public.consent_receipts    enable row level security;
alter table public.location_latest     enable row level security;
alter table public.location_samples    enable row level security;
alter table public.ingest_ledger       enable row level security;
alter table public.trip_sessions       enable row level security;
alter table public.trip_viewers        enable row level security;
alter table public.places              enable row level security;
alter table public.geofence_rules      enable row level security;
alter table public.geofence_states     enable row level security;
alter table public.geofence_events     enable row level security;
alter table public.emergency_contacts  enable row level security;
alter table public.sos_sessions        enable row level security;
alter table public.sos_recipients      enable row level security;
alter table public.notifications       enable row level security;
alter table public.outbox              enable row level security;
alter table public.abuse_reports       enable row level security;
alter table public.security_audit      enable row level security;

-- Helper: are two users connected through an active relationship?
create or replace function app.are_connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.relationships r
    where r.state = 'active'
      and r.user_a = least(a, b) and r.user_b = greatest(a, b)
  );
$$;

create or replace function app.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function app.shares_circle(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_members m1
    join public.circle_members m2 on m1.circle_id = m2.circle_id
    where m1.user_id = a and m2.user_id = b
  );
$$;

grant usage on schema app to authenticated;
grant execute on function app.are_connected(uuid, uuid), app.is_blocked(uuid, uuid), app.shares_circle(uuid, uuid) to authenticated;

-- profiles: own row, or minimal profile of connected / same-circle users.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or ((app.are_connected(id, (select auth.uid())) or app.shares_circle(id, (select auth.uid())))
        and not app.is_blocked(id, (select auth.uid())))
  );

create policy user_settings_select on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));

create policy devices_select on public.devices for select to authenticated
  using (user_id = (select auth.uid()));

create policy relationships_select on public.relationships for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy invitations_select on public.invitations for select to authenticated
  using (issuer_id = (select auth.uid()));

create policy blocks_select on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy circles_select on public.circles for select to authenticated
  using (exists (select 1 from public.circle_members m where m.circle_id = id and m.user_id = (select auth.uid())));

create policy circle_members_select on public.circle_members for select to authenticated
  using (app.shares_circle(user_id, (select auth.uid())) or user_id = (select auth.uid()));

-- Grants: owner manages through RPCs; viewer sees only that a grant exists.
create policy sharing_grants_select on public.sharing_grants for select to authenticated
  using (owner_id = (select auth.uid()) or viewer_id = (select auth.uid()));

create policy consent_receipts_select on public.consent_receipts for select to authenticated
  using (owner_id = (select auth.uid()));

-- location_latest: owner only. Viewers use get_visible_people().
create policy location_latest_select on public.location_latest for select to authenticated
  using (user_id = (select auth.uid()));

create policy location_samples_select on public.location_samples for select to authenticated
  using (user_id = (select auth.uid()));

create policy trip_sessions_select on public.trip_sessions for select to authenticated
  using (owner_id = (select auth.uid()));

create policy trip_viewers_select on public.trip_viewers for select to authenticated
  using (viewer_id = (select auth.uid())
         or exists (select 1 from public.trip_sessions t where t.id = trip_id and t.owner_id = (select auth.uid())));

-- Places: owner, or recipient/subject of a non-revoked rule on that place.
create policy places_select on public.places for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.geofence_rules g
      where g.place_id = public.places.id and g.status in ('pending', 'active')
        and (select auth.uid()) in (g.subject_id, g.recipient_id)
    )
  );

create policy geofence_rules_select on public.geofence_rules for select to authenticated
  using ((select auth.uid()) in (subject_id, recipient_id, requested_by));

create policy geofence_events_select on public.geofence_events for select to authenticated
  using (subject_id = (select auth.uid()));

create policy emergency_contacts_select on public.emergency_contacts for select to authenticated
  using ((select auth.uid()) in (owner_id, recipient_id));

create policy sos_sessions_select on public.sos_sessions for select to authenticated
  using (owner_id = (select auth.uid()));

create policy sos_recipients_select on public.sos_recipients for select to authenticated
  using (recipient_id = (select auth.uid())
         or exists (select 1 from public.sos_sessions s where s.id = sos_id and s.owner_id = (select auth.uid())));

create policy notifications_select on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

-- No policies for: invitation_attempts, ingest_ledger, geofence_states, outbox,
-- abuse_reports, security_audit  => inaccessible to clients (RPC/service only).

-- Lock down default table privileges: clients may only SELECT (filtered by RLS).
-- Every mutation goes through RPCs.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;

-- -----------------------------------------------------------------------------
-- New user bootstrap
-- -----------------------------------------------------------------------------
create or replace function app.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 40), ''),
             split_part(coalesce(new.email, 'user'), '@', 1))
  );
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

create or replace function app.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Storage: private avatars bucket. Path convention: <user_id>/<file>
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy avatars_owner_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_read_connected on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or app.are_connected(((storage.foldername(name))[1])::uuid, (select auth.uid()))
      or app.shares_circle(((storage.foldername(name))[1])::uuid, (select auth.uid()))
    )
  );
