import { describe, expect, it } from 'vitest';
import { PROFILES, ProfileGovernor, selectProfile } from './power-profile';

const base = { activity: 'WALKING' as const, batteryPct: 80, charging: false, liveTripActive: false };

describe('selectProfile', () => {
  it('prioritises low battery, then live trips', () => {
    expect(selectProfile({ ...base, batteryPct: 10, liveTripActive: true })).toBe('low_battery');
    expect(selectProfile({ ...base, batteryPct: 10, charging: true })).toBe('walking');
    expect(selectProfile({ ...base, liveTripActive: true })).toBe('live_trip');
  });
  it('maps activities', () => {
    expect(selectProfile({ ...base, activity: 'STILL' })).toBe('stationary');
    expect(selectProfile({ ...base, activity: 'IN_VEHICLE' })).toBe('moving');
    expect(selectProfile({ ...base, activity: 'UNKNOWN' })).toBe('walking');
  });
});

describe('PROFILES', () => {
  it('keeps low-power profiles waking on time alone so heartbeats can run', () => {
    expect(PROFILES.stationary.distanceIntervalM).toBe(0);
    expect(PROFILES.stationary.timeIntervalMs).toBe(120_000);
    expect(PROFILES.low_battery.distanceIntervalM).toBe(0);
    expect(PROFILES.low_battery.timeIntervalMs).toBe(180_000);
  });
});

describe('ProfileGovernor', () => {
  it('waits holdMs before downgrading/switching normal profiles', () => {
    const g = new ProfileGovernor(30_000);
    expect(g.evaluate({ ...base, activity: 'STILL' }, 0)).toBeNull();
    expect(g.evaluate({ ...base, activity: 'STILL' }, 10_000)).toBeNull();
    expect(g.evaluate({ ...base, activity: 'STILL' }, 31_000)).toBe('stationary');
  });
  it('switches immediately for live trips and back', () => {
    const g = new ProfileGovernor(30_000);
    expect(g.evaluate({ ...base, liveTripActive: true }, 0)).toBe('live_trip');
    expect(g.evaluate(base, 1000)).toBe('walking');
  });
  it('cancels a pending change when the target flips back', () => {
    const g = new ProfileGovernor(30_000);
    g.evaluate({ ...base, activity: 'STILL' }, 0);
    expect(g.evaluate(base, 10_000)).toBeNull();
    expect(g.evaluate({ ...base, activity: 'STILL' }, 35_000)).toBeNull();
    expect(g.profile).toBe('walking');
  });
});
