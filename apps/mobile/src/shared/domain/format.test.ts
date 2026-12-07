import { describe, expect, it } from 'vitest';
import {
  extractInviteCode,
  formatClock,
  formatDistance,
  formatDuration,
  formatRelativeTime,
  formatSpeed,
  freshnessOf,
  initials,
  isPlausibleInviteCode,
} from './format';

describe('freshnessOf', () => {
  it('applies spec thresholds', () => {
    expect(freshnessOf(0, 30_000)).toBe('live');
    expect(freshnessOf(0, 30_001)).toBe('delayed');
    expect(freshnessOf(0, 300_000)).toBe('delayed');
    expect(freshnessOf(0, 300_001)).toBe('last_known');
  });
});

describe('formatters', () => {
  it('formats distances', () => {
    expect(formatDistance(4)).toBe('1 m');
    expect(formatDistance(437)).toBe('440 m');
    expect(formatDistance(2300)).toBe('2.3 km');
    expect(formatDistance(23_400)).toBe('23 km');
    expect(formatDistance(-1)).toBe('—');
    expect(formatDistance(1609.344 * 2, 'imperial')).toBe('2.0 mi');
  });

  it('never renders 0 for unknown speed', () => {
    expect(formatSpeed(null)).toBeNull();
    expect(formatSpeed(-1)).toBeNull();
    expect(formatSpeed(11.67)).toBe('42 km/h');
    expect(formatSpeed(0)).toBe('0 km/h');
  });

  it('formats relative time and durations', () => {
    expect(formatRelativeTime(0, 5_000)).toBe('just now');
    expect(formatRelativeTime(0, 45_000)).toBe('45 s ago');
    expect(formatRelativeTime(0, 8 * 60_000)).toBe('8 min ago');
    expect(formatRelativeTime(0, 3 * 3600_000)).toBe('3 h ago');
    expect(formatRelativeTime(0, 8 * 60_000, 'es')).toBe('hace 8 min');
    expect(formatRelativeTime(0, 2_000, 'es')).toBe('ahora');
    expect(formatDuration(56 * 60_000)).toBe('56 min');
    expect(formatDuration(127 * 60_000)).toBe('2 h 7 min');
    expect(formatDuration(120 * 60_000)).toBe('2 h');
  });

  it('computes initials', () => {
    expect(initials('Emma')).toBe('E');
    expect(initials('  Juan David  Martinez ')).toBe('JM');
    expect(initials('')).toBe('?');
  });
});

describe('invite codes', () => {
  it('validates the unambiguous alphabet', () => {
    expect(isPlausibleInviteCode('ABCDE-FGH23')).toBe(true);
    expect(isPlausibleInviteCode('ABCDE-FGH20')).toBe(false); // 0 not allowed
    expect(isPlausibleInviteCode('SHORT')).toBe(false);
  });

  it('extracts codes from deep links and raw text', () => {
    expect(extractInviteCode('seeyou://invite/ABCDE-FGH23')).toBe('ABCDEFGH23');
    expect(extractInviteCode('https://seeyou.app/join?code=abcdefgh23')).toBe('ABCDEFGH23');
    expect(extractInviteCode('seeyou://join/ABCDEFGH23')).toBe('ABCDEFGH23');
    expect(extractInviteCode('abcde-fgh23')).toBe('ABCDEFGH23');
    expect(extractInviteCode('https://evil.example/whatever')).toBeNull();
  });
});

describe('formatClock', () => {
  it('never contains a breakable space (keeps "p. m." with the time)', () => {
    const s = formatClock(Date.UTC(2026, 11, 6, 23, 21), 'es-CO');
    expect(s).not.toMatch(/[  ]/);
    expect(s).toMatch(/\d/);
  });
});
