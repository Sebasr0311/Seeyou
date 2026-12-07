-- Capture authorization is independent of whether anyone currently sees a marker.
create or replace function public.get_capture_purpose()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  return exists (
    select 1 from public.user_settings s where s.user_id = uid and (
      s.history_enabled
      or (not s.sharing_paused and exists (
        select 1 from public.sharing_grants g
        where g.owner_id = uid and g.status = 'active'
          and (g.expires_at is null or g.expires_at > now())
      ))
      or exists (select 1 from public.trip_sessions t
        where t.owner_id = uid and t.state = 'ACTIVE' and t.expires_at > now())
      or exists (select 1 from public.geofence_rules r
        where r.subject_id = uid and r.status = 'active')
    )
  );
end;
$$;

revoke all on function public.get_capture_purpose() from public, anon;
grant execute on function public.get_capture_purpose() to authenticated;
