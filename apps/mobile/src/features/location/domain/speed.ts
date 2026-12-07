import { distanceMeters } from './geo';
import type { RawFix } from './types';

/** Physically plausible upper bound for a phone carried by a person on land (≈ 300 km/h). */
export const MAX_PLAUSIBLE_SPEED_MPS = 83;
/** Native speed with uncertainty above this is discarded (m/s ≈ 18 km/h). */
const MAX_SPEED_UNCERTAINTY_MPS = 5;

export const mpsToKmh = (mps: number) => mps * 3.6;
export const mpsToMph = (mps: number) => mps * 2.236_936;

/**
 * Returns the native speed when it is trustworthy, otherwise null (spec §10, RN-10:
 * never show 0 km/h when speed is unknown).
 */
export function nativeSpeed(fix: RawFix): number | null {
  const { speed, speedAccuracy } = fix;
  if (speed == null || !Number.isFinite(speed) || speed < 0) return null;
  if (speed > MAX_PLAUSIBLE_SPEED_MPS) return null;
  if (speedAccuracy != null && speedAccuracy >= 0 && speedAccuracy > MAX_SPEED_UNCERTAINTY_MPS) return null;
  return speed;
}

/**
 * Estimates speed from two fixes of the same source. Requires a valid time delta and a
 * displacement larger than the combined measurement noise; otherwise returns null.
 */
export function estimateSpeed(prev: RawFix, next: RawFix): number | null {
  const dtS = (next.timestamp - prev.timestamp) / 1000;
  if (!(dtS >= 1 && dtS <= 120)) return null;
  const accA = prev.accuracy ?? 50;
  const accB = next.accuracy ?? 50;
  if (accA > 65 || accB > 65) return null;
  const d = distanceMeters(prev, next);
  const noise = Math.hypot(accA, accB);
  if (d <= noise) return null;
  const v = d / dtS;
  return v > MAX_PLAUSIBLE_SPEED_MPS ? null : v;
}

/** Exponential moving average that resets after gaps so latency is never hidden. */
export class SpeedSmoother {
  private value: number | null = null;
  private lastTs = 0;

  constructor(
    private readonly alpha = 0.45,
    private readonly maxGapMs = 30_000,
  ) {}

  push(speed: number | null, timestamp: number): number | null {
    if (speed == null) {
      if (timestamp - this.lastTs > this.maxGapMs) this.value = null;
      return this.value;
    }
    if (this.value == null || timestamp - this.lastTs > this.maxGapMs) {
      this.value = speed;
    } else {
      this.value = this.alpha * speed + (1 - this.alpha) * this.value;
    }
    this.lastTs = timestamp;
    return this.value;
  }

  reset() {
    this.value = null;
    this.lastTs = 0;
  }
}
