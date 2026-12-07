import type { Activity, CaptureSettings, PowerProfile } from './types';

/**
 * Orientative capture targets (spec §09). These are requests to the OS, never
 * guarantees: iOS/Android decide actual delivery cadence.
 */
export const PROFILES: Record<PowerProfile, CaptureSettings> = {
  stationary: {
    profile: 'stationary',
    timeIntervalMs: 120_000,
    // 0 m: the OS must keep delivering time-based fixes while still, otherwise the
    // engine never wakes up and the presence heartbeat cannot run.
    distanceIntervalM: 0,
    uploadIntervalMs: 180_000,
    accuracy: 'balanced',
  },
  walking: {
    profile: 'walking',
    timeIntervalMs: 20_000,
    distanceIntervalM: 20,
    uploadIntervalMs: 30_000,
    accuracy: 'balanced',
  },
  moving: {
    profile: 'moving',
    timeIntervalMs: 6_000,
    distanceIntervalM: 25,
    uploadIntervalMs: 12_000,
    accuracy: 'high',
  },
  live_trip: {
    profile: 'live_trip',
    timeIntervalMs: 4_000,
    distanceIntervalM: 10,
    uploadIntervalMs: 5_000,
    accuracy: 'high',
  },
  low_battery: {
    profile: 'low_battery',
    timeIntervalMs: 180_000,
    // 0 m for the same reason as `stationary`: time-based wake-ups keep presence alive.
    distanceIntervalM: 0,
    uploadIntervalMs: 300_000,
    accuracy: 'low',
  },
};

export interface ProfileInput {
  activity: Activity;
  batteryPct: number | null;
  charging: boolean | null;
  liveTripActive: boolean;
}

export function selectProfile(input: ProfileInput): PowerProfile {
  const lowBattery = input.batteryPct != null && input.batteryPct <= 15 && !input.charging;
  if (lowBattery) return 'low_battery';
  if (input.liveTripActive) return 'live_trip';
  switch (input.activity) {
    case 'IN_VEHICLE':
    case 'CYCLING':
    case 'RUNNING':
      return 'moving';
    case 'WALKING':
      return 'walking';
    case 'STILL':
      return 'stationary';
    default:
      return 'walking';
  }
}

/**
 * Hysteresis for profile changes: restarting OS updates is expensive, so a new
 * profile must persist for `holdMs` unless it raises precision for a live trip
 * or drops into low battery mode (both immediate).
 */
export class ProfileGovernor {
  private current: PowerProfile = 'walking';
  private pending: PowerProfile | null = null;
  private pendingSince = 0;

  constructor(private readonly holdMs = 45_000) {}

  get profile(): PowerProfile {
    return this.current;
  }

  /** Returns the new profile when the OS subscription must be reconfigured, otherwise null. */
  evaluate(input: ProfileInput, now: number): PowerProfile | null {
    const target = selectProfile(input);
    if (target === this.current) {
      this.pending = null;
      return null;
    }
    const immediate = target === 'live_trip' || target === 'low_battery' || this.current === 'live_trip';
    if (immediate) {
      this.current = target;
      this.pending = null;
      return target;
    }
    if (this.pending !== target) {
      this.pending = target;
      this.pendingSince = now;
      return null;
    }
    if (now - this.pendingSince >= this.holdMs) {
      this.current = target;
      this.pending = null;
      return target;
    }
    return null;
  }

  force(profile: PowerProfile) {
    this.current = profile;
    this.pending = null;
  }
}
