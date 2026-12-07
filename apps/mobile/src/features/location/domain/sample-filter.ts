import { distanceMeters, isValidCoordinate } from './geo';
import { MAX_PLAUSIBLE_SPEED_MPS } from './speed';
import type { RawFix } from './types';

export type RejectReason =
  'invalid_coordinate' | 'future' | 'too_old' | 'poor_accuracy' | 'duplicate' | 'out_of_order' | 'jump' | 'mocked';

export interface FilterResult {
  accepted: boolean;
  reason?: RejectReason;
}

export interface FilterOptions {
  maxAccuracyM: number;
  maxAgeMs: number;
  maxFutureMs: number;
}

const DEFAULTS: FilterOptions = { maxAccuracyM: 1500, maxAgeMs: 7 * 24 * 3600_000, maxFutureMs: 120_000 };

/**
 * Stateful pipeline step: validate -> deduplicate -> order -> drop impossible jumps.
 * Mock locations are rejected for sharing (spec §23: detect when the platform allows,
 * never as a sole ban signal).
 */
export class SampleFilter {
  private last: RawFix | null = null;
  private readonly opts: FilterOptions;

  constructor(opts: Partial<FilterOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
  }

  check(fix: RawFix, now: number): FilterResult {
    if (!isValidCoordinate(fix) || !Number.isFinite(fix.timestamp))
      return { accepted: false, reason: 'invalid_coordinate' };
    if (fix.mocked) return { accepted: false, reason: 'mocked' };
    if (fix.timestamp > now + this.opts.maxFutureMs) return { accepted: false, reason: 'future' };
    if (fix.timestamp < now - this.opts.maxAgeMs) return { accepted: false, reason: 'too_old' };
    const acc = fix.accuracy ?? Number.POSITIVE_INFINITY;
    if (!(acc >= 0) || acc > this.opts.maxAccuracyM) return { accepted: false, reason: 'poor_accuracy' };

    const prev = this.last;
    if (prev) {
      if (fix.timestamp === prev.timestamp && fix.latitude === prev.latitude && fix.longitude === prev.longitude) {
        return { accepted: false, reason: 'duplicate' };
      }
      if (fix.timestamp < prev.timestamp) return { accepted: false, reason: 'out_of_order' };
      const dt = (fix.timestamp - prev.timestamp) / 1000;
      const d = distanceMeters(prev, fix);
      const slack = acc + (prev.accuracy ?? 0);
      // A jump is only impossible when it exceeds both noise and physical speed.
      if (dt > 0 && d - slack > MAX_PLAUSIBLE_SPEED_MPS * dt && d > 1000) {
        return { accepted: false, reason: 'jump' };
      }
    }
    this.last = fix;
    return { accepted: true };
  }

  get lastAccepted(): RawFix | null {
    return this.last;
  }

  reset() {
    this.last = null;
  }
}
