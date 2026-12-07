import { rpc } from '@/core/supabase/rpc';
import { supabase } from '@/core/supabase/client';
import type {
  ActiveTrip,
  AppNotification,
  AudienceEntry,
  Circle,
  Contact,
  DeviceRow,
  GeofenceEventType,
  GeofenceRequest,
  Grant,
  HistoryPoint,
  Invitation,
  InvitationPreview,
  LocationScope,
  Me,
  Place,
  PlaceIcon,
  SosView,
  TripModeLabel,
  TripSummary,
  VisiblePerson,
} from './types';

/**
 * Thin, typed gateway over the Supabase RPC surface. UI code depends on this module
 * (a port), never on supabase-js directly, so the backend can be swapped for a
 * dedicated API later without touching screens.
 */
export const api = {
  me: () => rpc<Me>('get_me'),
  updateSettings: (p: { history_enabled?: boolean; retention_days?: 1 | 7 | 30; units?: 'metric' | 'imperial' }) =>
    rpc<void>('update_settings', {
      p_history_enabled: p.history_enabled ?? null,
      p_retention_days: p.retention_days ?? null,
      p_units: p.units ?? null,
    }),
  /** undefined keeps a field; avatar_path null clears the avatar. */
  updateProfile: async (p: { display_name?: string; avatar_path?: string | null; locale?: 'es' | 'en' }) => {
    const { error } = await supabase.rpc('update_profile', {
      p_display_name: p.display_name ?? null,
      p_avatar_path: p.avatar_path === undefined ? null : (p.avatar_path ?? ''),
      p_locale: p.locale ?? null,
    });
    if (error) throw error;
  },

  // Devices
  listDevices: async (): Promise<DeviceRow[]> => {
    const { data, error } = await supabase
      .from('devices')
      .select('id, platform, model, app_version, last_seen_at, revoked_at, created_at')
      .order('last_seen_at', { ascending: false });
    if (error) throw error;
    return data as DeviceRow[];
  },
  setLocationSource: (deviceId: string) => rpc<void>('set_location_source', { p_device_id: deviceId }),
  revokeDevice: (deviceId: string) => rpc<void>('revoke_device', { p_device_id: deviceId }),
  /** Detaches this phone's push token from the account (sign-out). */
  releasePushToken: (deviceId: string) => rpc<void>('release_push_token', { p_device_id: deviceId }),

  // Invitations & contacts
  createInvitation: () => rpc<Invitation>('create_invitation'),
  previewInvitation: (code: string) => rpc<InvitationPreview>('preview_invitation', { p_code: code }),
  acceptInvitation: (code: string) =>
    rpc<{ relationship_id: string; contact_id: string }>('accept_invitation', { p_code: code }),
  cancelInvitation: (id: string) => rpc<void>('cancel_invitation', { p_id: id }),
  listContacts: () => rpc<Contact[]>('list_contacts'),
  removeContact: (id: string) => rpc<void>('remove_contact', { p_contact: id }),
  blockUser: (id: string) => rpc<void>('block_user', { p_target: id }),
  unblockUser: (id: string) => rpc<void>('unblock_user', { p_target: id }),
  listBlocked: () => rpc<{ id: string; display_name: string; blocked_at: string }[]>('list_blocked'),
  reportUser: (id: string, category: string, details: string) =>
    rpc<void>('report_user', { p_target: id, p_category: category, p_details: details }),

  // Sharing
  setGrant: (p: {
    viewerId: string;
    scope: LocationScope;
    speed: boolean;
    activity: boolean;
    battery: boolean;
    eta: boolean;
    durationMinutes: number | null;
  }) =>
    rpc<Grant | null>('set_sharing_grant', {
      p_viewer: p.viewerId,
      p_scope: p.scope,
      p_speed: p.speed,
      p_activity: p.activity,
      p_battery: p.battery,
      p_eta: p.eta,
      p_duration_minutes: p.durationMinutes,
    }),
  revokeGrant: (viewerId: string) => rpc<void>('revoke_sharing_grant', { p_viewer: viewerId }),
  setPaused: (paused: boolean) => rpc<void>('set_sharing_paused', { p_paused: paused }),
  visiblePeople: () => rpc<VisiblePerson[]>('get_visible_people'),
  myAudience: () => rpc<AudienceEntry[]>('get_my_audience'),

  // Places
  listPlaces: () => rpc<Place[]>('list_places'),
  upsertPlace: (p: { id?: string | null; label: string; icon: PlaceIcon; lat: number; lng: number; radius: number }) =>
    rpc<string>('upsert_place', {
      p_id: p.id ?? null,
      p_label: p.label,
      p_icon: p.icon,
      p_lat: p.lat,
      p_lng: p.lng,
      p_radius: p.radius,
    }),
  deletePlace: (id: string) => rpc<void>('delete_place', { p_id: id }),
  requestGeofence: (p: { placeId: string; subjectId: string; recipientId: string; event: GeofenceEventType }) =>
    rpc<string>('request_geofence', {
      p_place: p.placeId,
      p_subject: p.subjectId,
      p_recipient: p.recipientId,
      p_event: p.event,
    }),
  respondGeofence: (ruleId: string, accept: boolean) =>
    rpc<void>('respond_geofence', { p_rule: ruleId, p_accept: accept }),
  revokeGeofence: (ruleId: string) => rpc<void>('revoke_geofence', { p_rule: ruleId }),
  geofenceRequests: () => rpc<GeofenceRequest[]>('list_geofence_requests'),

  // Trips & history
  startTrip: (p: {
    mode: TripModeLabel;
    destinationLabel: string | null;
    destLat: number | null;
    destLng: number | null;
    durationMinutes: number;
    viewers: string[];
  }) =>
    rpc<string>('start_trip', {
      p_mode_label: p.mode,
      p_destination_label: p.destinationLabel,
      p_dest_lat: p.destLat,
      p_dest_lng: p.destLng,
      p_duration_minutes: p.durationMinutes,
      p_viewers: p.viewers,
    }),
  endTrip: (id: string, arrived: boolean) => rpc<void>('end_trip', { p_trip: id, p_arrived: arrived }),
  activeTrip: () => rpc<ActiveTrip | null>('get_active_trip'),
  listTrips: () => rpc<TripSummary[]>('list_trips', { p_limit: 50 }),
  history: (from: Date, to: Date) =>
    rpc<HistoryPoint[]>('get_my_history', { p_from: from.toISOString(), p_to: to.toISOString() }),
  deleteHistory: () => rpc<void>('delete_my_history'),

  // Circles
  listCircles: () => rpc<Circle[]>('list_circles'),
  createCircle: (name: string, emoji: string, members: string[]) =>
    rpc<string>('create_circle', { p_name: name, p_emoji: emoji, p_members: members }),
  addCircleMember: (circleId: string, memberId: string) =>
    rpc<void>('add_circle_member', { p_circle: circleId, p_member: memberId }),
  leaveCircle: (circleId: string) => rpc<void>('leave_circle', { p_circle: circleId }),

  // Safety
  emergencyContacts: async (): Promise<string[]> => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return [];
    const { data, error } = await supabase
      .from('emergency_contacts')
      .select('recipient_id')
      .eq('owner_id', auth.user.id);
    if (error) throw error;
    return (data ?? []).map((r) => r.recipient_id as string);
  },
  setEmergencyContacts: (ids: string[]) => rpc<void>('set_emergency_contacts', { p_contacts: ids }),
  triggerSos: (lat: number | null, lng: number | null, acc: number | null) =>
    rpc<{ id: string; recipients: number }>('trigger_sos', { p_lat: lat, p_lng: lng, p_acc: acc }),
  /** The caller's own active, unexpired SOS (if any) with its recipient count. */
  myActiveSos: async (): Promise<{ id: string; recipients: number } | null> => {
    const { data, error } = await supabase
      .from('sos_sessions')
      .select('id, sos_recipients(count)')
      .eq('state', 'active')
      .gt('expires_at', new Date().toISOString())
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const counts = data.sos_recipients as unknown as { count: number }[] | null;
    return { id: data.id as string, recipients: counts?.[0]?.count ?? 0 };
  },
  cancelSos: (id: string) => rpc<void>('cancel_sos', { p_sos: id }),
  ackSos: (id: string) => rpc<void>('ack_sos', { p_sos: id }),
  getSos: (id: string) => rpc<SosView | null>('get_sos', { p_sos: id }),

  // Notifications
  notifications: () => rpc<AppNotification[]>('list_notifications', { p_limit: 60 }),
  markNotificationsRead: () => rpc<void>('mark_notifications_read'),

  // Privacy
  exportMyData: () => rpc<Record<string, unknown>>('export_my_data'),
  deleteAccount: async () => {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) throw error;
  },
};
