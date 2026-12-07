import { describe, expect, it } from 'vitest';
import { ActivityFusion, activityFromSpeed } from './activity';

describe('activityFromSpeed', () => {
  it('never guesses from unknown speed', () => {
    expect(activityFromSpeed(null)).toBe('UNKNOWN');
  });
  it('maps clear speed bands and abstains on overlaps', () => {
    expect(activityFromSpeed(0.1)).toBe('STILL');
    expect(activityFromSpeed(1.3)).toBe('WALKING');
    expect(activityFromSpeed(2.8)).toBe('UNKNOWN');
    expect(activityFromSpeed(6)).toBe('UNKNOWN');
    expect(activityFromSpeed(15)).toBe('IN_VEHICLE');
  });
});

describe('ActivityFusion', () => {
  it('leaves UNKNOWN immediately but needs confirmations to switch known states', () => {
    const f = new ActivityFusion(2);
    expect(f.push({ os: 'WALKING', osConfidence: 0.9, speedMps: 1.2, timestamp: 1000 }).activity).toBe('WALKING');
    // A single isolated vehicle spike does not change the state.
    expect(f.push({ os: null, osConfidence: null, speedMps: 15, timestamp: 2000 }).activity).toBe('WALKING');
    expect(f.push({ os: null, osConfidence: null, speedMps: 15, timestamp: 3000 }).activity).toBe('IN_VEHICLE');
  });

  it('keeps vehicle state during a short traffic-light stop', () => {
    const f = new ActivityFusion(2, 120_000);
    f.push({ os: 'IN_VEHICLE', osConfidence: 0.9, speedMps: 12, timestamp: 0 });
    expect(f.state.activity).toBe('IN_VEHICLE');
    expect(f.push({ os: 'STILL', osConfidence: 0.9, speedMps: 0, timestamp: 30_000 }).activity).toBe('IN_VEHICLE');
    expect(f.push({ os: 'STILL', osConfidence: 0.9, speedMps: 0, timestamp: 60_000 }).activity).toBe('IN_VEHICLE');
    // After the grace period the stop becomes real.
    f.push({ os: 'STILL', osConfidence: 0.9, speedMps: 0, timestamp: 200_000 });
    expect(f.push({ os: 'STILL', osConfidence: 0.9, speedMps: 0, timestamp: 210_000 }).activity).toBe('STILL');
  });

  it('overrides contradictory OS STILL when moving fast', () => {
    const f = new ActivityFusion(1);
    expect(f.push({ os: 'STILL', osConfidence: 0.9, speedMps: 20, timestamp: 0 }).activity).toBe('IN_VEHICLE');
  });

  it('labels user-declared modes as USER and expires them', () => {
    const f = new ActivityFusion(2);
    f.setUserMode('IN_VEHICLE', 'MOTORCYCLE', 10_000);
    const s = f.push({ os: 'WALKING', osConfidence: 1, speedMps: 1, timestamp: 1000 });
    expect(s.source).toBe('USER');
    expect(s.vehicle).toBe('MOTORCYCLE');
    expect(f.push({ os: 'WALKING', osConfidence: 1, speedMps: 1, timestamp: 11_000 }).source).not.toBe('USER');
  });

  it('expires stale state to UNKNOWN', () => {
    const f = new ActivityFusion(2, 120_000, 60_000);
    f.push({ os: 'WALKING', osConfidence: 1, speedMps: 1, timestamp: 0 });
    const s = f.push({ os: null, osConfidence: null, speedMps: null, timestamp: 120_000 });
    expect(s.activity).toBe('UNKNOWN');
  });
});
