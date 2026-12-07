import type { Activity, ActivitySource, VehicleKind } from './types';

export interface ActivitySignal {
  /** Activity suggested by the OS motion API, if any. */
  os: Activity | null;
  /** OS confidence normalised to 0..1, or null when not comparable. */
  osConfidence: number | null;
  /** Smoothed speed in m/s, or null when unknown. */
  speedMps: number | null;
  timestamp: number;
}

export interface ActivityEstimate {
  activity: Activity;
  source: ActivitySource;
  confidence: number | null;
  vehicle: VehicleKind | null;
  since: number;
}

/** Speed-only heuristic. Deliberately conservative: overlapping ranges yield UNKNOWN. */
export function activityFromSpeed(speedMps: number | null): Activity {
  if (speedMps == null) return 'UNKNOWN';
  if (speedMps < 0.4) return 'STILL';
  if (speedMps < 2.2) return 'WALKING';
  if (speedMps < 3.2) return 'UNKNOWN'; // jogging vs slow cycling overlap
  if (speedMps > 9) return 'IN_VEHICLE';
  return 'UNKNOWN';
}

/**
 * Fuses OS activity and speed with hysteresis (spec §10): a new state must be observed
 * in `confirmations` consecutive windows before it replaces the current one, vehicle
 * state survives short stops (traffic lights) and stale states expire to UNKNOWN.
 */
export class ActivityFusion {
  private current: ActivityEstimate = {
    activity: 'UNKNOWN',
    source: 'UNKNOWN',
    confidence: null,
    vehicle: null,
    since: 0,
  };
  private candidate: Activity | null = null;
  private candidateCount = 0;
  private lastSignalAt: number | null = null;
  private userOverride: { vehicle: VehicleKind | null; activity: Activity; until: number } | null = null;

  constructor(
    private readonly confirmations = 2,
    private readonly vehicleStopGraceMs = 120_000,
    private readonly staleAfterMs = 10 * 60_000,
  ) {}

  /** User-declared mode ("I'm on a motorcycle") for a trip; labelled source USER. */
  setUserMode(activity: Activity, vehicle: VehicleKind | null, until: number) {
    this.userOverride = { activity, vehicle, until };
  }

  clearUserMode() {
    this.userOverride = null;
  }

  get state(): ActivityEstimate {
    return this.current;
  }

  push(signal: ActivitySignal): ActivityEstimate {
    const now = signal.timestamp;
    if (this.userOverride && now < this.userOverride.until) {
      this.lastSignalAt = now;
      this.current = {
        activity: this.userOverride.activity,
        source: 'USER',
        confidence: null,
        vehicle: this.userOverride.vehicle,
        since: this.current.source === 'USER' ? this.current.since : now,
      };
      return this.current;
    }
    if (this.userOverride && now >= this.userOverride.until) {
      this.userOverride = null;
      this.current = { activity: 'UNKNOWN', source: 'UNKNOWN', confidence: null, vehicle: null, since: now };
    }

    if (this.lastSignalAt != null && now - this.lastSignalAt > this.staleAfterMs) {
      this.current = { activity: 'UNKNOWN', source: 'UNKNOWN', confidence: null, vehicle: null, since: now };
      this.candidate = null;
      this.candidateCount = 0;
    }
    this.lastSignalAt = now;

    const fromSpeed = activityFromSpeed(signal.speedMps);
    let proposed: Activity;
    let source: ActivitySource;
    let confidence: number | null;

    const osUsable = signal.os && signal.os !== 'UNKNOWN' && (signal.osConfidence ?? 0.5) >= 0.5;
    if (osUsable) {
      proposed = signal.os!;
      source = 'OS';
      confidence = signal.osConfidence;
      // Contradiction guard: OS says STILL but we are clearly moving fast.
      if (proposed === 'STILL' && signal.speedMps != null && signal.speedMps > 5) {
        proposed = 'IN_VEHICLE';
        source = 'MODEL';
        confidence = 0.6;
      }
    } else {
      proposed = fromSpeed;
      source = proposed === 'UNKNOWN' ? 'UNKNOWN' : 'MODEL';
      confidence = proposed === 'UNKNOWN' ? null : 0.55;
    }

    // Keep vehicle state across short stops if there is no strong contrary signal.
    if (
      this.current.activity === 'IN_VEHICLE' &&
      (proposed === 'STILL' || proposed === 'UNKNOWN') &&
      now - this.lastVehicleMotion < this.vehicleStopGraceMs
    ) {
      return this.current;
    }
    if (proposed === 'IN_VEHICLE' && (signal.speedMps ?? 0) > 3) this.lastVehicleMotion = now;

    if (proposed === this.current.activity) {
      this.candidate = null;
      this.candidateCount = 0;
      this.current = { ...this.current, confidence, source };
      return this.current;
    }

    if (proposed === this.candidate) {
      this.candidateCount += 1;
    } else {
      this.candidate = proposed;
      this.candidateCount = 1;
    }

    // UNKNOWN is a weak state: it never needs confirmation to *leave*, and
    // a single isolated spike never changes a known state.
    const needed = this.current.activity === 'UNKNOWN' ? 1 : this.confirmations;
    if (this.candidateCount >= needed) {
      this.current = {
        activity: proposed,
        source,
        confidence,
        vehicle: proposed === 'IN_VEHICLE' ? 'UNKNOWN_VEHICLE' : null,
        since: now,
      };
      if (proposed === 'IN_VEHICLE') this.lastVehicleMotion = now;
      this.candidate = null;
      this.candidateCount = 0;
    }
    return this.current;
  }

  private lastVehicleMotion = 0;
}
