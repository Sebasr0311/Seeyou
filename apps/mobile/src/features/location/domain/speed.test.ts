import { describe, expect, it } from 'vitest';
import { estimateSpeed, mpsToKmh, nativeSpeed, SpeedSmoother } from './speed';
import type { RawFix } from './types';

const fix = (over: Partial<RawFix> = {}): RawFix => ({
  latitude: 10.47,
  longitude: -73.25,
  timestamp: 1_000_000,
  accuracy: 8,
  speed: null,
  heading: null,
  ...over,
});

describe('nativeSpeed', () => {
  it('rejects negative, null and implausible speeds', () => {
    expect(nativeSpeed(fix({ speed: -1 }))).toBeNull();
    expect(nativeSpeed(fix({ speed: null }))).toBeNull();
    expect(nativeSpeed(fix({ speed: 200 }))).toBeNull();
  });

  it('rejects speed with high uncertainty', () => {
    expect(nativeSpeed(fix({ speed: 10, speedAccuracy: 9 }))).toBeNull();
  });

  it('accepts a valid native speed', () => {
    expect(nativeSpeed(fix({ speed: 11.67, speedAccuracy: 1.2 }))).toBe(11.67);
  });
});

describe('estimateSpeed', () => {
  it('estimates speed for a clear displacement', () => {
    // ~111 m north in 10 s => ~11.1 m/s
    const v = estimateSpeed(fix(), fix({ latitude: 10.471, timestamp: 1_010_000 }));
    expect(v).not.toBeNull();
    expect(v!).toBeGreaterThan(10.5);
    expect(v!).toBeLessThan(11.7);
  });

  it('returns null when displacement is within GPS noise', () => {
    expect(estimateSpeed(fix(), fix({ latitude: 10.47005, timestamp: 1_005_000 }))).toBeNull();
  });

  it('returns null for invalid deltas and poor accuracy', () => {
    expect(estimateSpeed(fix(), fix({ latitude: 10.48, timestamp: 1_000_500 }))).toBeNull();
    expect(estimateSpeed(fix(), fix({ latitude: 10.48, timestamp: 1_500_000 }))).toBeNull();
    expect(estimateSpeed(fix({ accuracy: 120 }), fix({ latitude: 10.48, timestamp: 1_010_000 }))).toBeNull();
  });

  it('rejects GPS jumps that imply impossible speed', () => {
    expect(estimateSpeed(fix(), fix({ latitude: 11.47, timestamp: 1_010_000 }))).toBeNull();
  });
});

describe('SpeedSmoother', () => {
  it('smooths spikes and resets after long gaps', () => {
    const s = new SpeedSmoother(0.5, 30_000);
    expect(s.push(10, 0)).toBe(10);
    expect(s.push(20, 1000)).toBe(15);
    expect(s.push(null, 5000)).toBe(15);
    expect(s.push(null, 60_000)).toBeNull();
    expect(s.push(4, 61_000)).toBe(4);
  });

  it('converts units', () => {
    expect(mpsToKmh(10)).toBe(36);
  });
});
