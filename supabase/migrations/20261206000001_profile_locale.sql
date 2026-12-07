-- Profile edits go through an RPC (profiles has no UPDATE policy by design),
-- and notifications are written in the recipient's language.

alter table public.profiles
  add constraint profiles_locale_check check (locale in ('es', 'en'));

-- -----------------------------------------------------------------------------
-- update_profile: null keeps a field; '' clears the avatar.
-- -----------------------------------------------------------------------------
create or replace function public.update_profile(
  p_display_name text default null,
  p_avatar_path text default null,
  p_locale text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  name text := nullif(btrim(p_display_name), '');
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_display_name is not null and (name is null or char_length(name) > 40) then
    raise exception 'invalid_display_name' using errcode = '22023';
  end if;
  if p_avatar_path is not null and p_avatar_path <> ''
     and split_part(p_avatar_path, '/', 1) <> uid::text then
    raise exception 'invalid_avatar_path' using errcode = '22023';
  end if;
  if p_locale is not null and p_locale not in ('es', 'en') then
    raise exception 'invalid_locale' using errcode = '22023';
  end if;
  update public.profiles set
    display_name = coalesce(name, display_name),
    avatar_path = case when p_avatar_path is null then avatar_path
                       else nullif(p_avatar_path, '') end,
    locale = coalesce(p_locale, locale)
  where id = uid;
end;
$$;

revoke all on function public.update_profile(text, text, text) from public, anon;
grant execute on function public.update_profile(text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Localized notification copy. Callers keep passing English text; recipients
-- whose profile locale is Spanish get the Spanish version composed from the
-- notification type and its resource.
-- -----------------------------------------------------------------------------
create or replace function app.localized_notification(
  p_type public.notification_type, p_actor uuid, p_resource uuid, p_title text, p_body text
) returns table (title text, body text) language plpgsql stable security definer set search_path = '' as $$
declare
  a text := coalesce((select display_name from public.profiles where id = p_actor), 'Alguien');
  place text;
  dest text;
begin
  case p_type
    when 'invitation_accepted' then
      return query select 'Nuevo contacto'::text, a || ' aceptó tu invitación';
    when 'sharing_started' then
      return query select 'Te comparten su ubicación'::text, a || ' ahora comparte su ubicación contigo';
    when 'geofence_request' then
      return query select 'Solicitud de aviso de lugar'::text, a || ' quiere recibir avisos de tus llegadas y salidas';
    when 'geofence_arrival' then
      select label into place from public.places where id = p_resource;
      return query select 'Llegada'::text, a || ' llegó a ' || coalesce(place, 'un lugar');
    when 'geofence_departure' then
      select label into place from public.places where id = p_resource;
      return query select 'Salida'::text, a || ' salió de ' || coalesce(place, 'un lugar');
    when 'trip_started' then
      select nullif(left(destination_label, 40), '') into dest from public.trip_sessions where id = p_resource;
      return query select 'Trayecto iniciado'::text, a || ' inició un trayecto' || coalesce(' hacia ' || dest, '');
    when 'trip_completed' then
      return query select 'Llegó bien'::text, a || ' llegó bien a su destino';
    when 'sos' then
      return query select 'Alerta SOS'::text, a || ' necesita ayuda. Abre para ver su ubicación.';
    when 'sos_ack' then
      return query select 'SOS visto'::text, a || ' vio tu alerta SOS';
    else
      return query select p_title, p_body;
  end case;
end;
$$;

create or replace function app.notify(
  p_recipient uuid, p_actor uuid, p_type public.notification_type,
  p_resource uuid, p_title text, p_body text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  nid uuid;
  t text := p_title;
  b text := p_body;
begin
  if coalesce((select locale from public.profiles where id = p_recipient), 'es') = 'es' then
    select l.title, l.body into t, b
    from app.localized_notification(p_type, p_actor, p_resource, p_title, p_body) l;
  end if;
  insert into public.notifications (recipient_id, actor_id, type, resource_id, title, body)
  values (p_recipient, p_actor, p_type, p_resource, left(t, 80), left(b, 200))
  returning id into nid;
  insert into public.outbox (notification_id) values (nid);
  perform realtime.send(
    jsonb_build_object('type', p_type, 'id', nid),
    'notification', 'user:' || p_recipient::text, true
  );
end;
$$;
