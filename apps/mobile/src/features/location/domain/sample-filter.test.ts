import { describe, expect, it } from 'vitest';
import { SampleFilter } from './sample-filter';
import type { RawFix } from './types';

const NOW = 1_700_000_000_000;
const fix = (over: Partial<RawFix> = {}): RawFix => ({
  latitude: 10.47,
  longitude: -73.25,
  timestamp: NOW,
  accuracy: 10,
  speed: null,
  heading: null,
  ...over,
});

describe('SampleFilter', () => {
  it('accepts a valid fix and rejects an exact duplicate', () => {
    const f = new SampleFilter();
    expect(f.check(fix(), NOW).accepted).toBe(true);
    expect(f.check(fix(), NOW)).toEqual({ accepted: false, reason: 'duplicate' });
  });

  it('rejects invalid, future, stale, mocked and imprecise fixes', () => {
    const f = new SampleFilter();
    expect(f.check(fix({ latitude: 100 }), NOW).reason).toBe('invalid_coordinate');
    expect(f.check(fix({ timestamp: NOW + 10 * 60_000 }), NOW).reason).toBe('future');
    expect(f.check(fix({ timestamp: NOW - 30 * 24 * 3600_000 }), NOW).reason).toBe('too_old');
    expect(f.check(fix({ mocked: true }), NOW).reason).toBe('mocked');
    expect(f.check(fix({ accuracy: 5000 }), NOW).reason).toBe('poor_accuracy');
    expect(f.check(fix({ accuracy: null }), NOW).reason).toBe('poor_accuracy');
  });

  it('rejects out-of-order fixes', () => {
    const f = new SampleFilter();
    f.check(fix(), NOW);
    expect(f.check(fix({ timestamp: NOW - 1000, latitude: 10.471 }), NOW).reason).toBe('out_of_order');
  });

  it('rejects impossible jumps but allows fast legit movement', () => {
    const f = new SampleFilter();
    f.check(fix(), NOW);
    // 1.1 km in 10 s => 110 m/s => impossible
    expect(f.check(fix({ latitude: 10.48, timestamp: NOW + 10_000 }), NOW + 10_000).reason).toBe('jump');
    // 1.1 km in 60 s => ~18 m/s => fine
    expect(f.check(fix({ latitude: 10.48, timestamp: NOW + 60_000 }), NOW + 60_000).accepted).toBe(true);
  });
});
