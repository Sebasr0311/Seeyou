import { describe, expect, it } from 'vitest';
import type { VisiblePerson } from '@/core/api/types';
import { sortPeople, toPersonView } from './person-view';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const person = (id: string, name: string, secondsAgo: number | null, lat = 10.47): VisiblePerson => ({
  id,
  display_name: name,
  avatar_path: null,
  avatar_hue: 1,
  expires_at: null,
  trip: null,
  location:
    secondsAgo == null
      ? null
      : {
          scope: 'precise',
          lat,
          lng: -73.25,
          accuracy_m: 10,
          observed_at: new Date(NOW - secondsAgo * 1000).toISOString(),
          epoch: 1,
        },
});

describe('toPersonView', () => {
  it('derives freshness and distance', () => {
    const v = toPersonView(person('a', 'Ana', 5), { latitude: 10.48, longitude: -73.25 }, NOW);
    expect(v.freshness).toBe('live');
    expect(v.distanceM).toBeGreaterThan(1000);
    expect(v.lngLat).toEqual([-73.25, 10.47]);
  });

  it('handles people without a location and without my position', () => {
    const v = toPersonView(person('a', 'Ana', null), null, NOW);
    expect(v.freshness).toBe('none');
    expect(v.distanceM).toBeNull();
    expect(v.speedMps).toBeNull();
  });
});

describe('presence', () => {
  const withPresence = (patch: Partial<VisiblePerson>): VisiblePerson => ({ ...person('a', 'Ana', 3600), ...patch });

  it('maps a server offline presence and its last contact', () => {
    const v = toPersonView(
      withPresence({ presence: 'offline', online_at: new Date(NOW - 3_600_000).toISOString() }),
      null,
      NOW,
    );
    expect(v.presence).toBe('offline');
    expect(v.offline).toBe(true);
    expect(v.locationOff).toBe(false);
    expect(v.onlineAt).toBe(NOW - 3_600_000);
  });

  it('never derives offline on the client from location age alone', () => {
    const v = toPersonView(
      withPresence({ presence: 'online', online_at: new Date(NOW - 6 * 3_600_000).toISOString() }),
      null,
      NOW,
    );
    expect(v.offline).toBe(false);
    expect(v.freshness).toBe('last_known');
  });

  it('marks an online phone with an old location as stationary, not stale', () => {
    const v = toPersonView(withPresence({ presence: 'online' }), null, NOW);
    expect(v.stationary).toBe(true);
  });

  it('is not stationary when live, offline, unreachable or without a location', () => {
    expect(toPersonView({ ...person('a', 'Ana', 5), presence: 'online' }, null, NOW).stationary).toBe(false);
    expect(toPersonView(withPresence({ presence: 'offline' }), null, NOW).stationary).toBe(false);
    expect(toPersonView(withPresence({ presence: 'unreachable' }), null, NOW).stationary).toBe(false);
    expect(toPersonView({ ...person('a', 'Ana', null), presence: 'online' }, null, NOW).stationary).toBe(false);
  });

  it('treats unreachable as not offline (we are still asking the phone)', () => {
    expect(toPersonView(withPresence({ presence: 'unreachable' }), null, NOW).offline).toBe(false);
  });

  it('flags location turned off', () => {
    const v = toPersonView(withPresence({ presence: 'location_off' }), null, NOW);
    expect(v.locationOff).toBe(true);
    expect(v.offline).toBe(false);
  });

  it('defaults to unknown for older servers or unexpected values', () => {
    expect(toPersonView(withPresence({}), null, NOW).presence).toBe('unknown');
    expect(toPersonView(withPresence({ presence: 'weird' as never }), null, NOW).presence).toBe('unknown');
    expect(toPersonView(withPresence({ online_at: 'not a date' }), null, NOW).onlineAt).toBeNull();
  });

  it('exposes power saver only when the server sends it', () => {
    expect(toPersonView(withPresence({ power_saver: true }), null, NOW).powerSaver).toBe(true);
    expect(toPersonView(withPresence({}), null, NOW).powerSaver).toBe(false);
  });
});

describe('sortPeople', () => {
  it('orders live before stale, then by distance and name', () => {
    const me = { latitude: 10.47, longitude: -73.25 };
    const list = [
      toPersonView(person('c', 'Carla', 3600), me, NOW),
      toPersonView(person('b', 'Beto', 5, 10.5), me, NOW),
      toPersonView(person('a', 'Ana', 5, 10.471), me, NOW),
      toPersonView(person('d', 'Dani', null), me, NOW),
    ];
    expect(sortPeople(list).map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});
