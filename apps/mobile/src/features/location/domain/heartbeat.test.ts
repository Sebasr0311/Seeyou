import { describe, expect, it } from 'vitest';
import { HEARTBEAT_MS, IOS_BACKGROUND_CHECK_IN_S, isHeartbeatDue, nextCheckInSeconds } from './heartbeat';

describe('isHeartbeatDue', () => {
  it('is due when the last server contact is at least HEARTBEAT_MS old', () => {
    expect(isHeartbeatDue(0, HEARTBEAT_MS)).toBe(true);
    expect(isHeartbeatDue(1_000, 1_000 + HEARTBEAT_MS + 1)).toBe(true);
  });
  it('is not due right after a contact', () => {
    expect(isHeartbeatDue(1_000, 1_000 + HEARTBEAT_MS - 1)).toBe(false);
  });
  it('uses a 5 minute interval', () => {
    expect(HEARTBEAT_MS).toBe(5 * 60_000);
  });
});

describe('nextCheckInSeconds', () => {
  it('doubles the slowest profile cadence and adds a minute of slack (Android)', () => {
    // stationary: max(120 s, 180 s) * 2 + 60
    expect(nextCheckInSeconds('stationary', 'android', 'background')).toBe(420);
    // low_battery: max(180 s, 300 s) * 2 + 60
    expect(nextCheckInSeconds('low_battery', 'android', 'background')).toBe(660);
    // live_trip: max(4 s, 5 s) * 2 + 60
    expect(nextCheckInSeconds('live_trip', 'android', 'active')).toBe(70);
  });
  it('promises an hour on iOS in background (the OS may suspend the app)', () => {
    expect(IOS_BACKGROUND_CHECK_IN_S).toBe(3600);
    expect(nextCheckInSeconds('moving', 'ios', 'background')).toBe(3600);
    expect(nextCheckInSeconds('stationary', 'ios', 'active')).toBe(420);
  });
  it('stays inside the server range 60..7200', () => {
    for (const p of ['stationary', 'walking', 'moving', 'live_trip', 'low_battery'] as const) {
      const s = nextCheckInSeconds(p, 'android', 'background');
      expect(s).toBeGreaterThanOrEqual(60);
      expect(s).toBeLessThanOrEqual(7200);
    }
  });
});
