-- Security hardening found in the pre-production audit.
--
-- 1. app.localized_notification() is SECURITY DEFINER and was executable by every
--    authenticated user: calling it directly returned any user's display name and any
--    place / trip label by id, bypassing RLS. It is only meant to be called by
--    app.notify(), so nobody but the owner may execute it.
-- 2. app.are_connected / shares_circle / is_blocked let any signed-in user probe the
--    relationship graph between two arbitrary users. Row-level policies now go through
--    caller-scoped helpers that always compare against auth.uid(), and the raw helpers
--    are no longer executable by clients.
-- 3. A signed-out phone kept its push token, so it kept receiving the previous user's
--    notifications (names, SOS). release_push_token() lets the app detach it on sign-out.
-- 4. Tables never needed REFERENCES / TRIGGER for client roles.

-- 1 ---------------------------------------------------------------------------
revoke all on function app.localized_notification(public.notification_type, uuid, uuid, text, text)
  from public, anon, authenticated;

-- 2 ---------------------------------------------------------------------------
create or replace function app.can_see_profile(p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_target = auth.uid()
    or ((app.are_connected(p_target, auth.uid()) or app.shares_circle(p_target, auth.uid()))
        and not app.is_blocked(p_target, auth.uid()));
$$;

create or replace function app.shares_circle_with_me(p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.shares_circle(p_target, auth.uid());
$$;

-- Avatar objects live under "<owner uuid>/...". Text in, so a malformed folder name
-- can never make the policy throw.
create or replace function app.can_see_avatar(p_folder text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare target uuid;
begin
  if p_folder is null or p_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  target := p_folder::uuid;
  return app.can_see_profile(target);
end;
$$;

revoke all on function app.can_see_profile(uuid), app.shares_circle_with_me(uuid), app.can_see_avatar(text)
  from public, anon;
grant execute on function app.can_see_profile(uuid), app.shares_circle_with_me(uuid), app.can_see_avatar(text)
  to authenticated;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (app.can_see_profile(id));

drop policy if exists circle_members_select on public.circle_members;
create policy circle_members_select on public.circle_members for select to authenticated
  using (user_id = (select auth.uid()) or app.shares_circle_with_me(user_id));

drop policy if exists avatars_read_connected on storage.objects;
create policy avatars_read_connected on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and app.can_see_avatar((storage.foldername(name))[1]));

revoke all on function app.are_connected(uuid, uuid), app.shares_circle(uuid, uuid), app.is_blocked(uuid, uuid)
  from public, anon, authenticated;

-- 3 ---------------------------------------------------------------------------
create or replace function public.release_push_token(p_device_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := app.require_uid();
begin
  update public.devices set push_token = null
  where id = p_device_id and user_id = uid;
end;
$$;
revoke all on function public.release_push_token(uuid) from public, anon;
grant execute on function public.release_push_token(uuid) to authenticated;

-- 4 ---------------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select c.oid::regclass as rel from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p') loop
    execute format('revoke references, trigger on %s from anon, authenticated', t.rel);
  end loop;
end $$;
