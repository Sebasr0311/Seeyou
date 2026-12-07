import * as Battery from 'expo-battery';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import type { CheckInResult, CheckInState, IngestResult } from '@/core/api/types';
import { currentLang } from '@/core/i18n/i18n';
import { kv } from '@/core/storage/kv';
import { supabase } from '@/core/supabase/client';
import { rpc } from '@/core/supabase/rpc';
import { nextSequence, readDeviceState, writeDeviceState, type DeviceState } from '../data/device-registry';
import { offlineQueue } from '../data/offline-queue';
import { ActivityFusion } from '../domain/activity';
import { isHeartbeatDue, nextCheckInSeconds } from '../domain/heartbeat';
import { PROFILES, ProfileGovernor } from '../domain/power-profile';
import { SampleFilter } from '../domain/sample-filter';
import {
  shouldArmStationaryRegion,
  stationaryRegion,
  type ArmedRegion,
  type RegionFix,
} from '../domain/stationary-region';
import { estimateSpeed, nativeSpeed, SpeedSmoother } from '../domain/speed';
import type { Activity, EngineState, LocationSample, PowerProfile, RawFix, VehicleKind } from '../domain/types';

export const LOCATION_TASK = 'seeyou.location.updates';
/** iOS exit region around the resting position (distinct from any other geofencing task). */
export const STATIONARY_REGION_TASK = 'seeyou.stationary.region';
export { HEARTBEAT_MS } from '../domain/heartbeat';

/**
 * Persisted engine intent. The background task reads it on every wake-up, so the
 * capture loop does not depend on any React component being mounted (spec §09).
 */
export interface EngineIntent {
  enabled: boolean;
  liveTripUntil: number | null;
  captureEpoch: number;
  userMode: { activity: Activity; vehicle: VehicleKind | null; until: number } | null;
}

const INTENT_KEY = 'seeyou.engine.intent';
const defaultIntent: EngineIntent = { enabled: false, liveTripUntil: null, captureEpoch: 1, userMode: null };

export function readIntent(): EngineIntent {
  try {
    const raw = kv.get(INTENT_KEY);
    return raw ? { ...defaultIntent, ...(JSON.parse(raw) as Partial<EngineIntent>) } : defaultIntent;
  } catch {
    return defaultIntent;
  }
}

export function writeIntent(patch: Partial<EngineIntent>): EngineIntent {
  const next = { ...readIntent(), ...patch };
  kv.set(INTENT_KEY, JSON.stringify(next));
  return next;
}

/** Observable engine status for the UI (diagnostics, indicators). */
export interface EngineStatus {
  state: EngineState;
  profile: PowerProfile;
  activity: Activity;
  lastFixAt: number | null;
  lastUploadAt: number | null;
  pending: number;
  lastError: string | null;
  isLocationSource: boolean;
  last: { latitude: number; longitude: number; accuracy: number; speedMps: number | null } | null;
}

export const useEngineStatus = create<EngineStatus>(() => ({
  state: 'DISABLED',
  profile: 'walking',
  activity: 'UNKNOWN',
  lastFixAt: null,
  lastUploadAt: null,
  pending: 0,
  lastError: null,
  isLocationSource: true,
  last: null,
}));

const setStatus = (p: Partial<EngineStatus>) => useEngineStatus.setState(p);

// Pipeline state lives for the life of the JS runtime (foreground or headless task).
const filter = new SampleFilter();
const smoother = new SpeedSmoother();
const fusion = new ActivityFusion();
const governor = new ProfileGovernor();
let osActivity: { activity: Activity; confidence: number | null; at: number } | null = null;
let lastUploadAttempt = 0;
/** Last successful server round-trip (ingest or check-in); 0 = none in this runtime. */
let lastServerContactAt = 0;
let lastCheckInAt = 0;
/** Piggybacked check-ins after uploads are throttled to this interval. */
const CHECK_IN_MIN_INTERVAL_MS = 60_000;
let backoffUntil = 0;
let backoffMs = 0;
let flushing: Promise<void> | null = null;
let battery: { pct: number | null; charging: boolean | null; at: number } = { pct: null, charging: null, at: 0 };

async function readBattery() {
  if (Platform.OS === 'web') return battery;
  if (Date.now() - battery.at < 60_000) return battery;
  try {
    const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    battery = {
      pct: level >= 0 ? Math.round(level * 100) : null,
      charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
      at: Date.now(),
    };
  } catch {
    battery = { pct: null, charging: null, at: Date.now() };
  }
  return battery;
}

export function reportOsActivity(activity: Activity, confidence: number | null) {
  osActivity = { activity, confidence, at: Date.now() };
}

async function currentDevice(): Promise<DeviceState | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return null;
  return readDeviceState(uid);
}

/** Processes OS fixes: validate → speed → activity → profile → enqueue → maybe flush. */
export async function handleFixes(fixes: RawFix[]): Promise<void> {
  const intent = readIntent();
  if (!intent.enabled) return; // no purpose => no capture (spec §17 minimisation)
  const device = await currentDevice();
  if (!device) return;

  const now = Date.now();
  const bat = await readBattery();
  if (intent.userMode && intent.userMode.until > now) {
    fusion.setUserMode(intent.userMode.activity, intent.userMode.vehicle, intent.userMode.until);
  } else {
    fusion.clearUserMode();
  }

  const sorted = [...fixes].sort((a, b) => a.timestamp - b.timestamp);
  for (const fix of sorted) {
    const prev = filter.lastAccepted;
    if (!filter.check(fix, now).accepted) continue;

    const raw = nativeSpeed(fix) ?? (prev ? estimateSpeed(prev, fix) : null);
    const speed = smoother.push(raw, fix.timestamp);
    const os = osActivity && now - osActivity.at < 120_000 ? osActivity : null;
    const est = fusion.push({
      os: os?.activity ?? null,
      osConfidence: os?.confidence ?? null,
      speedMps: speed,
      timestamp: fix.timestamp,
    });

    const sample: LocationSample = {
      sampleId: Crypto.randomUUID(),
      sequence: nextSequence(device),
      observedAt: fix.timestamp,
      latitude: fix.latitude,
      longitude: fix.longitude,
      accuracyM: Math.round((fix.accuracy ?? 0) * 10) / 10,
      speedMps: speed == null ? null : Math.round(speed * 100) / 100,
      speedAccuracyMps: fix.speedAccuracy != null && fix.speedAccuracy >= 0 ? fix.speedAccuracy : null,
      heading: fix.heading != null && fix.heading >= 0 && fix.heading < 360 ? fix.heading : null,
      activity: est.activity,
      activitySource: est.source,
      activityConfidence: est.confidence,
      vehicle: est.vehicle,
      batteryPct: bat.pct,
      charging: bat.charging,
    };
    await offlineQueue.enqueue(sample, intent.captureEpoch);
    setStatus({
      lastFixAt: fix.timestamp,
      activity: est.activity,
      last: { latitude: fix.latitude, longitude: fix.longitude, accuracy: sample.accuracyM, speedMps: sample.speedMps },
    });
  }

  // Adaptive power profile with hysteresis.
  const liveTripActive = !!intent.liveTripUntil && intent.liveTripUntil > now;
  const change = governor.evaluate(
    { activity: fusion.state.activity, batteryPct: bat.pct, charging: bat.charging, liveTripActive },
    now,
  );
  if (change) await applyProfile(change);
  await maybeArmStationaryRegion();

  const due = now - lastUploadAttempt >= PROFILES[governor.profile].uploadIntervalMs;
  // Nearly dead battery: send right away so viewers keep the "last place seen".
  const dying = bat.pct != null && bat.pct <= 5 && !bat.charging;
  if (due || liveTripActive || dying) await flush();
}

/**
 * Uploads queued samples in idempotent batches with exponential backoff + jitter, then
 * checks in (presence): after uploads (throttled), when no contact for HEARTBEAT_MS, or
 * always when `checkIn` is 'always' (wake-ups, resume, reconnect).
 */
export function flush(force = false, checkIn: 'auto' | 'always' = 'auto'): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    try {
      const now = Date.now();
      if (!force && now < backoffUntil) return;
      lastUploadAttempt = now;
      const device = await currentDevice();
      if (!device) return;
      const intent = readIntent();

      let uploaded = false;
      let stale = false;
      for (let round = 0; round < 5; round++) {
        const batch = await offlineQueue.peek(50, intent.captureEpoch);
        if (batch.length === 0) break;
        const res = await ingest(device, batch.map(toWire));
        uploaded = true;
        if (res.stale_source) {
          stale = true;
          await onStaleSource(device, res);
          break;
        }
        const done = [...res.accepted, ...res.duplicates, ...res.rejected.map((r) => r.sample_id ?? '')].filter(
          Boolean,
        );
        await offlineQueue.remove(done);
        if (res.has_purpose === false) {
          await offlineQueue.clear();
          break;
        }
        if (batch.length < 50) break;
      }
      const at = Date.now();
      const checkInDue =
        checkIn === 'always' ||
        (uploaded && at - lastCheckInAt >= CHECK_IN_MIN_INTERVAL_MS) ||
        isHeartbeatDue(lastServerContactAt, at);
      if (!stale && checkInDue) {
        const res = await sendCheckIn(device);
        if (res.stale_source) await onStaleSource(device, res);
      }
      backoffMs = 0;
      backoffUntil = 0;
      setStatus({
        lastUploadAt: Date.now(),
        lastError: null,
        pending: await offlineQueue.count(),
        state: stateFor(true),
      });
    } catch (e) {
      const code = (e as { code?: string }).code ?? 'network';
      if (code === 'device_revoked' || code === 'not_authenticated') {
        await offlineQueue.clear();
        await stopEngine();
        setStatus({ lastError: code });
        return;
      }
      backoffMs = Math.min(backoffMs ? backoffMs * 2 : 5_000, 5 * 60_000);
      backoffUntil = Date.now() + backoffMs + Math.random() * 1500;
      setStatus({ lastError: code, state: 'OFFLINE_BUFFERING', pending: await offlineQueue.count().catch(() => 0) });
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

async function ingest(device: DeviceState, samples: ReturnType<typeof toWire>[]): Promise<IngestResult> {
  const res = await rpc<IngestResult>('ingest_locations', {
    p_device_id: device.deviceId,
    p_source_epoch: device.sourceEpoch,
    p_samples: samples,
  });
  lastServerContactAt = Date.now();
  return res;
}

async function readCheckInState(): Promise<CheckInState> {
  const appState = AppState.currentState === 'active' ? 'active' : 'background';
  const [level, services, bat, powerSaver] = await Promise.all([
    permissionLevel().catch((): PermissionLevel => 'none'),
    Location.hasServicesEnabledAsync().catch(() => true),
    readBattery(),
    Platform.OS === 'web' ? Promise.resolve(null) : Battery.isLowPowerModeEnabledAsync().catch(() => null),
  ]);
  return {
    next_check_in_s: nextCheckInSeconds(governor.profile, Platform.OS, appState),
    battery_pct: bat.pct,
    charging: bat.charging,
    power_saver: powerSaver,
    location_permission: level === 'background' ? 'always' : level,
    location_services: services,
    app_state: appState,
  };
}

/** Presence check-in: proves this phone is reachable and promises the next contact. */
async function sendCheckIn(device: DeviceState): Promise<CheckInResult> {
  const res = await rpc<CheckInResult>('device_checkin', {
    p_device_id: device.deviceId,
    p_source_epoch: device.sourceEpoch,
    p_state: await readCheckInState(),
  });
  lastServerContactAt = lastCheckInAt = Date.now();
  return res;
}

/** Another device became the location source: stop sending from this one. */
async function onStaleSource(
  device: DeviceState,
  res: Pick<IngestResult, 'current_source_epoch' | 'is_location_source'>,
) {
  writeDeviceState({
    ...device,
    sourceEpoch: res.current_source_epoch,
    isLocationSource: res.is_location_source,
  });
  setStatus({ isLocationSource: res.is_location_source });
  await offlineQueue.clear();
  if (!res.is_location_source) await stopEngine();
}

function toWire(s: LocationSample) {
  return {
    sample_id: s.sampleId,
    sequence: s.sequence,
    observed_at: new Date(s.observedAt).toISOString(),
    latitude: s.latitude,
    longitude: s.longitude,
    horizontal_accuracy_m: s.accuracyM,
    speed_mps: s.speedMps,
    speed_accuracy_mps: s.speedAccuracyMps,
    heading: s.heading,
    activity: s.activity,
    activity_source: s.activitySource,
    activity_confidence: s.activityConfidence,
    vehicle: s.vehicle,
    battery_pct: s.batteryPct,
    charging: s.charging,
  };
}

function stateFor(online: boolean): EngineState {
  if (!readIntent().enabled) return 'DISABLED';
  if (!online) return 'OFFLINE_BUFFERING';
  return governor.profile === 'stationary' || governor.profile === 'low_battery'
    ? 'TRACKING_LOW_POWER'
    : 'TRACKING_ACTIVE';
}

const accuracyFor = (a: 'balanced' | 'high' | 'low') =>
  a === 'high' ? Location.Accuracy.High : a === 'low' ? Location.Accuracy.Low : Location.Accuracy.Balanced;

async function applyProfile(profile: PowerProfile) {
  setStatus({ profile, state: stateFor(true) });
  if (Platform.OS === 'web') return;
  const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (!started) return;
  await startUpdates(profile);
}

export type PermissionLevel = 'none' | 'foreground' | 'background';

export async function permissionLevel(): Promise<PermissionLevel> {
  const fg = await Location.getForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'none';
  if (Platform.OS === 'web') return 'foreground';
  const bg = await Location.getBackgroundPermissionsAsync();
  return bg.status === 'granted' ? 'background' : 'foreground';
}

async function startUpdates(profile: PowerProfile) {
  const cfg = PROFILES[profile];
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: accuracyFor(cfg.accuracy),
    timeInterval: cfg.timeIntervalMs,
    distanceInterval: cfg.distanceIntervalM,
    deferredUpdatesInterval: profile === 'live_trip' ? 0 : Math.min(cfg.uploadIntervalMs, 60_000),
    deferredUpdatesDistance: profile === 'live_trip' ? 0 : cfg.distanceIntervalM,
    activityType: Location.LocationActivityType.Other,
    pausesUpdatesAutomatically: profile === 'stationary',
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle:
        currentLang() === 'es' ? 'Seeyou está compartiendo tu ubicación' : 'Seeyou is sharing your location',
      notificationBody:
        currentLang() === 'es'
          ? 'Solo con las personas que elegiste. Toca para gestionar o pausar.'
          : 'Only with the people you chose. Tap to manage or pause.',
      notificationColor: '#285BEE',
      killServiceOnDestroy: false,
    },
  });
}

/**
 * Starts capture when the user has a valid purpose and OS permission. Never
 * triggered remotely: only the owner's own app state can call this (spec §09).
 */
export async function startEngine(): Promise<EngineState> {
  if (Platform.OS === 'web') {
    setStatus({ state: 'RESTRICTED' });
    return 'RESTRICTED';
  }
  const level = await permissionLevel();
  if (level === 'none') {
    setStatus({ state: 'RESTRICTED' });
    return 'RESTRICTED';
  }
  writeIntent({ enabled: true });
  const intent = readIntent();
  const liveTrip = !!intent.liveTripUntil && intent.liveTripUntil > Date.now();
  const profile = liveTrip ? 'live_trip' : governor.profile;
  governor.force(profile);
  try {
    await startUpdates(profile);
  } catch {
    setStatus({ state: 'RESTRICTED', lastError: 'start_failed' });
    return 'RESTRICTED';
  }
  const state: EngineState = level === 'background' ? stateFor(true) : 'TRACKING_ACTIVE';
  setStatus({ state, profile });
  return state;
}

export async function stopEngine(opts: { purge?: boolean } = {}): Promise<void> {
  writeIntent({ enabled: false });
  if (Platform.OS !== 'web') {
    const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
    if (started) await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => undefined);
  }
  await disarmStationaryRegion();
  if (opts.purge) await offlineQueue.clear().catch(() => undefined);
  filter.reset();
  smoother.reset();
  setStatus({ state: 'DISABLED', pending: opts.purge ? 0 : useEngineStatus.getState().pending });
}

/** Live trip = voluntary high-frequency profile that expires on its own. */
export async function setLiveTrip(until: number | null, userMode: EngineIntent['userMode'] = null) {
  writeIntent({ liveTripUntil: until, userMode });
  if (readIntent().enabled) {
    const profile: PowerProfile = until && until > Date.now() ? 'live_trip' : 'walking';
    governor.force(profile);
    await applyProfile(profile);
  }
}

/** Bumps the local capture epoch: queued samples from the previous consent are dropped. */
export async function onConsentChanged(captureEpoch: number) {
  const intent = readIntent();
  if (intent.captureEpoch !== captureEpoch) {
    writeIntent({ captureEpoch });
    await offlineQueue.clear().catch(() => undefined);
    await disarmStationaryRegion();
  }
}

// -----------------------------------------------------------------------------
// iOS stationary exit region + wake-ups
// -----------------------------------------------------------------------------
const REGION_KEY = 'seeyou.engine.stationaryRegion';

function readArmedRegion(): ArmedRegion | null {
  try {
    const raw = kv.get(REGION_KEY);
    return raw ? (JSON.parse(raw) as ArmedRegion) : null;
  } catch {
    return null;
  }
}

function lastRegionFix(): RegionFix | null {
  const last = useEngineStatus.getState().last;
  return last ? { latitude: last.latitude, longitude: last.longitude, accuracy: last.accuracy } : null;
}

/** (Re-)arms the exit region at `fix` (iOS + "always" permission only). */
async function armStationaryRegion(fix: RegionFix): Promise<void> {
  if (Platform.OS !== 'ios' || (await permissionLevel()) !== 'background') return;
  const region = stationaryRegion(fix);
  try {
    // Calling it again replaces the task's regions: there is only ever one.
    await Location.startGeofencingAsync(STATIONARY_REGION_TASK, [region]);
    kv.set(REGION_KEY, JSON.stringify({ latitude: region.latitude, longitude: region.longitude, radius: region.radius }));
  } catch {
    // Geofencing is a best-effort wake-up aid; capture keeps working without it.
  }
}

/** Arms the region when the engine is stationary and the fix left the armed one. */
export async function maybeArmStationaryRegion(): Promise<void> {
  const fix = lastRegionFix();
  const arm = shouldArmStationaryRegion({
    platform: Platform.OS,
    profile: governor.profile,
    enabled: readIntent().enabled,
    fix,
    armedAt: readArmedRegion(),
  });
  if (arm && fix) await armStationaryRegion(fix);
}

export async function disarmStationaryRegion(): Promise<void> {
  kv.remove(REGION_KEY);
  if (Platform.OS !== 'ios') return;
  const started = await Location.hasStartedGeofencingAsync(STATIONARY_REGION_TASK).catch(() => false);
  if (started) await Location.stopGeofencingAsync(STATIONARY_REGION_TASK).catch(() => undefined);
}

/** The person left the resting region: capture now, upload + check in, re-arm there. */
export async function onStationaryRegionExit(): Promise<void> {
  if (!readIntent().enabled) return;
  const fix = await currentFix();
  if (fix) await handleFixes([fixFromLocation(fix)]);
  await flush(true, 'always');
  if (fix) {
    await armStationaryRegion({
      latitude: fix.coords.latitude,
      longitude: fix.coords.longitude,
      accuracy: fix.coords.accuracy,
    });
  }
}

/** Any wake-up (silent push, resume, reconnect): upload backlog and check in now. */
export async function wakeAndCheckIn(): Promise<void> {
  await flush(true, 'always');
}

/** Instant best guess (any age) for centering UI; never prompts or waits for GPS. */
export async function quickFix(): Promise<Location.LocationObject | null> {
  try {
    if ((await permissionLevel()) === 'none') return null;
    return await Location.getLastKnownPositionAsync();
  } catch {
    return null;
  }
}

/** One-shot fix used for SOS / place creation / immediate refresh in foreground. */
export async function currentFix(): Promise<Location.LocationObject | null> {
  try {
    const level = await permissionLevel();
    if (level === 'none') return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 15_000, requiredAccuracy: 100 });
    if (last) return last;
    // Never block on the OS "improve accuracy" dialog (it would stall an SOS),
    // and never wait forever for a fresh fix: fall back to an older known one.
    const fresh = Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: false,
    }).catch(() => null);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FIX_TIMEOUT_MS));
    const fix = await Promise.race([fresh, timeout]);
    return fix ?? (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }));
  } catch {
    return null;
  }
}

const FIX_TIMEOUT_MS = 8_000;

export function fixFromLocation(l: Location.LocationObject): RawFix {
  return {
    latitude: l.coords.latitude,
    longitude: l.coords.longitude,
    timestamp: l.timestamp,
    accuracy: l.coords.accuracy,
    speed: l.coords.speed,
    heading: l.coords.heading,
    mocked: l.mocked,
  };
}
