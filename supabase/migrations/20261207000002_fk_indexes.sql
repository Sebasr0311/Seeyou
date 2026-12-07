-- Covering indexes for foreign keys (Supabase performance advisor 0001).
-- Deleting an account cascades through every table that references auth.users;
-- without these, each cascade step is a sequential scan.
create index if not exists abuse_reports_reporter_idx      on public.abuse_reports (reporter_id);
create index if not exists abuse_reports_target_idx        on public.abuse_reports (target_id);
create index if not exists circles_creator_idx             on public.circles (creator_id);
create index if not exists emergency_contacts_recipient_idx on public.emergency_contacts (recipient_id);
create index if not exists geofence_events_place_idx       on public.geofence_events (place_id);
create index if not exists geofence_rules_requested_by_idx on public.geofence_rules (requested_by);
create index if not exists geofence_states_subject_idx     on public.geofence_states (subject_id);
create index if not exists invitations_accepted_by_idx     on public.invitations (accepted_by);
create index if not exists location_latest_device_idx      on public.location_latest (device_id);
create index if not exists notifications_actor_idx         on public.notifications (actor_id);
create index if not exists outbox_device_idx               on public.outbox (device_id);
create index if not exists outbox_notification_idx         on public.outbox (notification_id);
create index if not exists user_settings_active_device_idx on public.user_settings (active_device_id);

-- Rate-limit log gets a surrogate key (advisor 0004); rows are still pruned daily.
alter table public.invitation_attempts add column if not exists id bigint generated always as identity;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invitation_attempts_pkey') then
    alter table public.invitation_attempts add constraint invitation_attempts_pkey primary key (id);
  end if;
end $$;
