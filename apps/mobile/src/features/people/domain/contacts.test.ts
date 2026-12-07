import { describe, expect, it } from 'vitest';
import type { Contact, Grant } from '@/core/api/types';
import { durationFromGrant, filterContacts, isOutgoingActive, normalizeSearch, sortContacts } from './contacts';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const grant = (over: Partial<Grant> = {}): Grant => ({
  id: 'g',
  location_scope: 'precise',
  speed_allowed: false,
  activity_allowed: false,
  battery_allowed: false,
  eta_allowed: false,
  history_allowed: false,
  starts_at: '2026-12-01T00:00:00Z',
  expires_at: null,
  status: 'active',
  epoch: 1,
  updated_at: '2026-12-01T00:00:00Z',
  ...over,
});
const contact = (id: string, name: string, out: Grant | null, inActive: boolean): Contact => ({
  id,
  display_name: name,
  avatar_path: null,
  avatar_hue: 0,
  connected_at: null,
  outgoing: out,
  incoming: inActive ? { status: 'active', location_scope: 'precise', expires_at: null, active: true } : null,
});

describe('search', () => {
  it('ignores accents and case', () => {
    expect(normalizeSearch('  Ángela ')).toBe('angela');
    const list = [contact('1', 'Ángela Ruiz', null, false), contact('2', 'Bruno', null, false)];
    expect(filterContacts(list, 'ange').map((c) => c.id)).toEqual(['1']);
    expect(filterContacts(list, '')).toHaveLength(2);
  });
});

describe('isOutgoingActive', () => {
  it('rejects none scope, paused and expired grants', () => {
    expect(isOutgoingActive(grant(), NOW)).toBe(true);
    expect(isOutgoingActive(grant({ location_scope: 'none' }), NOW)).toBe(false);
    expect(isOutgoingActive(grant({ status: 'paused' }), NOW)).toBe(false);
    expect(isOutgoingActive(grant({ expires_at: '2026-12-05T11:59:00Z' }), NOW)).toBe(false);
    expect(isOutgoingActive(null, NOW)).toBe(false);
  });
});

describe('sortContacts', () => {
  it('puts mutual sharing first, then incoming, then alphabetical', () => {
    const list = [
      contact('z', 'Zoe', null, false),
      contact('a', 'Ana', null, false),
      contact('m', 'Mia', grant(), true),
      contact('i', 'Ivan', null, true),
    ];
    expect(sortContacts(list, NOW).map((c) => c.id)).toEqual(['m', 'i', 'a', 'z']);
  });
});

describe('durationFromGrant', () => {
  it('maps remaining time to the nearest option', () => {
    expect(durationFromGrant(grant(), NOW)).toBeNull();
    expect(durationFromGrant(grant({ expires_at: new Date(NOW + 10 * 60_000).toISOString() }), NOW)).toBe(15);
    expect(durationFromGrant(grant({ expires_at: new Date(NOW + 50 * 60_000).toISOString() }), NOW)).toBe(60);
    expect(durationFromGrant(grant({ expires_at: new Date(NOW + 300 * 60_000).toISOString() }), NOW)).toBe(480);
  });
});
