/** Pure domain types for the location engine. No React / Expo imports here. */

export type Activity = 'UNKNOWN' | 'STILL' | 'WALKING' | 'RUNNING' | 'CYCLING' | 'IN_VEHICLE' | 'OTHER';
export type ActivitySource = 'OS' | 'MODEL' | 'USER' | 'UNKNOWN';
export type VehicleKind = 'CAR' | 'MOTORCYCLE' | 'BUS' | 'OTHER_VEHICLE' | 'UNKNOWN_VEHICLE';

export interface Coordinate {
  latitude: number;
  longitude: number;
}

/** Raw fix as delivered by the OS adapter (expo-location / native module). */
export interface RawFix extends Coordinate {
  /** Epoch milliseconds when the OS observed the fix. */
  timestamp: number;
  accuracy: number | null;
  /** Native speed in m/s; negative or null when unavailable. */
  speed: number | null;
  speedAccuracy?: number | null;
  heading: number | null;
  mocked?: boolean;
}

/** Validated, enriched sample ready to be queued for upload. */
export interface LocationSample extends Coordinate {
  sampleId: string;
  sequence: number;
  observedAt: number;
  accuracyM: number;
  speedMps: number | null;
  speedAccuracyMps: number | null;
  heading: number | null;
  activity: Activity;
  activitySource: ActivitySource;
  activityConfidence: number | null;
  vehicle: VehicleKind | null;
  batteryPct: number | null;
  charging: boolean | null;
}

export type PowerProfile = 'stationary' | 'walking' | 'moving' | 'live_trip' | 'low_battery';

export interface CaptureSettings {
  profile: PowerProfile;
  /** Minimum milliseconds between OS deliveries. */
  timeIntervalMs: number;
  /** Minimum metres moved before OS delivers. */
  distanceIntervalM: number;
  /** How often queued samples are flushed to the server. */
  uploadIntervalMs: number;
  accuracy: 'balanced' | 'high' | 'low';
}

export type EngineState =
  | 'DISABLED'
  | 'REQUESTING_PERMISSION'
  | 'READY'
  | 'TRACKING_ACTIVE'
  | 'TRACKING_LOW_POWER'
  | 'OFFLINE_BUFFERING'
  | 'RESTRICTED';
