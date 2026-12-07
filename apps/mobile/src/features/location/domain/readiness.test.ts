import { describe, expect, it } from 'vitest';
import { backgroundReadiness } from './readiness';

const ok = { platform: 'android', permission: 'background', servicesEnabled: true, lowPower: false } as const;

describe('backgroundReadiness', () => {
  it('has no warnings when everything allows background sharing (Android)', () => {
    expect(backgroundReadiness(ok)).toEqual([]);
  });
  it('asks for "always" location when permission is foreground-only or missing', () => {
    expect(backgroundReadiness({ ...ok, permission: 'foreground' })).toEqual(['permissionAlways']);
    expect(backgroundReadiness({ ...ok, permission: 'none' })).toEqual(['permissionAlways']);
  });
  it('flags location services off and power saver', () => {
    expect(backgroundReadiness({ ...ok, servicesEnabled: false })).toEqual(['servicesOff']);
    expect(backgroundReadiness({ ...ok, lowPower: true })).toEqual(['powerSaver']);
  });
  it('adds the do-not-swipe-away tip on iOS only when something else needs attention', () => {
    expect(backgroundReadiness({ ...ok, platform: 'ios' })).toEqual([]);
    expect(backgroundReadiness({ ...ok, platform: 'ios', lowPower: true })).toEqual(['powerSaver', 'iosKeepOpen']);
  });
  it('shows nothing on web', () => {
    expect(backgroundReadiness({ ...ok, platform: 'web', permission: 'none' })).toEqual([]);
  });
});
