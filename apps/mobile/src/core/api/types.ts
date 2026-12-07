/** Contracts mirroring the JSON returned by Supabase RPCs (supabase/migrations/*_rpc.sql). */
import type { Activity, ActivitySource, VehicleKind } from '@/features/location/domain/types';

export type LocationScope = 'none' | 'approximate' | 'precise';
export type GrantStatus = 'active' | 'paused' | 'expired' | 'revoked';

export interface MeSettings {
  sharing_paused: boolean;
  history_enabled: boolean;
  retention_days: 1 | 7 | 30;
  active_device_id: string | null;
  units: 'metric' | 'imperial';
  capture_epoch: number;
}

export interface Me {
  id: string;
  display_name: string;
  avatar_path: string | null;
  avatar_hue: number;
  locale: string;
  settings: MeSettings;
}

export interface Grant {
  id: string;
  location_scope: LocationScope;
  speed_allowed: boolean;
  activity_allowed: boolean;
  battery_allowed: boolean;
  eta_allowed: boolean;
  history_allowed: boolean;
  starts_at: string;
  expires_at: string | null;
  status: GrantStatus;
  epoch: number;
  updated_at: string;
}

export interface Contact {
  id: string;
  display_name: string;
  avatar_path: string | null;
  avatar_hue: number;
  connected_at: string | null;
  outgoing: Grant | null;
  incoming: { status: GrantStatus; location_scope: LocationScope; expires_at: string | null; active: boolean } | null;
}

export interface ProjectedLocation {
  scope: 'precise' | 'approximate';
  lat: number;
  lng: number;
  accuracy_m: number;
  heading?: number | null;
  speed_mps?: number | null;
  activity?: Activity | null;
  vehicle?: VehicleKind | null;
  activity_source?: ActivitySource | null;
  battery_pct?: number | null;
  battery_charging?: boolean | null;
  observed_at: string;
  epoch: number;
}

export interface VisibleTrip {
  id: string;
  state: string;
  destination_label: string | null;
  eta_at: string | null;
  mode_label: string | null;
}

export interface VisiblePerson {
  id: string;
  display_name: string;
  avatar_path: string | null;
  avatar_hue: number;
  expires_at: string | null;
  location: ProjectedLocation | null;
  trip: VisibleTrip | null;
  /** Server-derived presence of the owner's location source (absent on older servers). */
  presence?: Presence;
  /** Last server contact (samples or check-in) of the owner's location source. */
  online_at?: string | null;
  /** Only present when the grant allows battery details. */
  power_saver?: boolean | null;
  charging?: boolean | null;
}

export type Presence = 'online' | 'unreachable' | 'offline' | 'location_off' | 'unknown';

/** Device state sent with every check-in (see public.device_checkin). */
export interface CheckInState {
  next_check_in_s: number;
  battery_pct: number | null;
  charging: boolean | null;
  power_saver: boolean | null;
  location_permission: 'always' | 'foreground' | 'none';
  location_services: boolean;
  app_state: 'active' | 'background';
}

export interface CheckInResult {
  stale_source: boolean;
  is_location_source: boolean;
  current_source_epoch: number;
  server_time: string;
}

export interface Invitation {
  id: string;
  code: string;
  expires_at: string;
}

export interface InvitationPreview {
  issuer_id: string;
  display_name: string;
  avatar_path: string | null;
  avatar_hue: number;
  expires_at: string;
  already_connected: boolean;
}

export type PlaceIcon = 'home' | 'work' | 'school' | 'gym' | 'cafe' | 'park' | 'heart' | 'pin';
export type GeofenceEventType = 'arrival' | 'departure' | 'both';

export interface GeofenceRule {
  id: string;
  subject_id: string;
  recipient_id: string;
  requested_by: string;
  event_type: GeofenceEventType;
  status: 'pending' | 'active' | 'declined' | 'revoked';
  subject_name: string;
  recipient_name: string;
  subject_hue: number;
  recipient_hue: number;
}

export interface Place {
  id: string;
  label: string;
  icon: PlaceIcon;
  radius_m: number;
  lat: number;
  lng: number;
  is_owner: boolean;
  rules: GeofenceRule[];
}

export interface GeofenceRequest {
  id: string;
  place_label: string;
  place_icon: PlaceIcon;
  radius_m: number;
  event_type: GeofenceEventType;
  requested_by: string;
  requester_name: string;
  requester_hue: number;
  created_at: string;
}

export type TripModeLabel = 'car' | 'motorcycle' | 'bus' | 'bicycle' | 'walking' | 'unspecified';

export interface ActiveTrip {
  id: string;
  state: 'ACTIVE' | 'ARRIVAL_SUGGESTED';
  mode_label: TripModeLabel;
  destination_label: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  start_at: string;
  expires_at: string;
  distance_m: number;
  eta_at: string | null;
  viewers: { id: string; display_name: string; avatar_hue: number }[];
}

export interface TripSummary {
  id: string;
  state: 'ACTIVE' | 'ARRIVAL_SUGGESTED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
  mode_label: TripModeLabel;
  destination_label: string | null;
  start_at: string;
  end_at: string | null;
  distance_m: number;
}

export interface HistoryPoint {
  lat: number;
  lng: number;
  accuracy_m: number;
  speed_mps: number | null;
  activity: Activity;
  observed_at: string;
}

export interface Circle {
  id: string;
  name: string;
  emoji: string;
  is_admin: boolean;
  members: {
    id: string;
    display_name: string;
    avatar_hue: number;
    avatar_path: string | null;
    role: 'admin' | 'member';
  }[];
}

export interface AudienceEntry {
  viewer_id: string;
  display_name: string;
  avatar_hue: number;
  avatar_path: string | null;
  scope: LocationScope;
  speed: boolean;
  activity: boolean;
  battery: boolean;
  eta: boolean;
  expires_at: string | null;
  updated_at: string;
}

export type NotificationType =
  | 'invitation_accepted'
  | 'sharing_started'
  | 'geofence_request'
  | 'geofence_arrival'
  | 'geofence_departure'
  | 'trip_started'
  | 'trip_completed'
  | 'sos'
  | 'sos_ack'
  | 'account_security';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  resource_id: string | null;
  actor_id: string | null;
  actor_hue: number | null;
  read_at: string | null;
  created_at: string;
}

export interface SosView {
  id: string;
  state: 'active' | 'cancelled' | 'resolved' | 'expired';
  owner_id: string;
  owner_name: string;
  owner_hue: number;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  started_at: string;
  recipients: { id: string; display_name: string; delivery_state: string; acknowledged_at: string | null }[] | null;
}

export interface DeviceRow {
  id: string;
  platform: 'ios' | 'android' | 'web';
  model: string | null;
  app_version: string | null;
  last_seen_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface IngestResult {
  accepted: string[];
  duplicates: string[];
  rejected: { sample_id: string | null; code: string }[];
  stale_source: boolean;
  current_source_epoch: number;
  is_location_source: boolean;
  has_purpose?: boolean;
  next_sync_after_ms?: number;
}
