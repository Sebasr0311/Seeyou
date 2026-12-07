import { describe, expect, it } from 'vitest';
import { STATIONARY_REGION_ID, shouldArmStationaryRegion, stationaryRegion } from './stationary-region';

const fix = { latitude: 4.7, longitude: -74.07, accuracy: 20 };

describe('stationaryRegion', () => {
  it('centres a 150 m region on the fix', () => {
    expect(stationaryRegion(fix)).toEqual({
      identifier: STATIONARY_REGION_ID,
      latitude: 4.7,
      longitude: -74.07,
      radius: 150,
      notifyOnEnter: false,
      notifyOnExit: true,
    });
    expect(STATIONARY_REGION_ID).toBe('seeyou-stationary');
  });
  it('grows to twice the accuracy for poor fixes', () => {
    expect(stationaryRegion({ ...fix, accuracy: 120 }).radius).toBe(240);
    expect(stationaryRegion({ ...fix, accuracy: null }).radius).toBe(150);
  });
});

describe('shouldArmStationaryRegion', () => {
  const base = { platform: 'ios' as const, profile: 'stationary' as const, enabled: true, armedAt: null, fix };

  it('arms on iOS when stationary with a known fix and nothing armed', () => {
    expect(shouldArmStationaryRegion(base)).toBe(true);
  });
  it('does not arm without a fix, while sharing is off, or when not stationary', () => {
    expect(shouldArmStationaryRegion({ ...base, fix: null })).toBe(false);
    expect(shouldArmStationaryRegion({ ...base, enabled: false })).toBe(false);
    expect(shouldArmStationaryRegion({ ...base, profile: 'walking' })).toBe(false);
  });
  it('is iOS only (Android keeps time-based fixes)', () => {
    expect(shouldArmStationaryRegion({ ...base, platform: 'android' })).toBe(false);
  });
  it('does not re-arm while the armed region still covers the fix', () => {
    const armedAt = { latitude: 4.7, longitude: -74.07, radius: 150 };
    expect(shouldArmStationaryRegion({ ...base, armedAt })).toBe(false);
  });
  it('re-arms once the fix has left the armed region', () => {
    const armedAt = { latitude: 4.71, longitude: -74.07, radius: 150 }; // ~1.1 km away
    expect(shouldArmStationaryRegion({ ...base, armedAt })).toBe(true);
  });
});
