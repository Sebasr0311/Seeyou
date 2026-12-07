import { describe, expect, it, vi } from 'vitest';

vi.mock('@/core/supabase/client', () => ({ supabase: {} }));
vi.mock('@/features/auth/session-store', () => ({ useSession: () => null }));
vi.mock('@/core/query/query-client', () => ({ qk: {} }));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => null }));

const { applyLocationEvent, applyRevocation } = await import('./realtime');

const person = (epoch: number, observed: string) => ({
  id: 'a',
  display_name: 'Ana',
  avatar_path: null,
  avatar_hue: 10,
  expires_at: null,
  trip: null,
  location: { scope: 'precise' as const, lat: 1, lng: 2, accuracy_m: 5, observed_at: observed, epoch },
});

describe('realtime cache reconciliation', () => {
  it('applies newer events', () => {
    const list = [person(1, '2026-12-05T10:00:00Z')];
    const next = applyLocationEvent(list, {
      owner_id: 'a',
      location: { ...list[0]!.location, lat: 9, observed_at: '2026-12-05T10:00:10Z' },
    });
    expect(next![0]!.location!.lat).toBe(9);
  });

  it('ignores out-of-order and older-epoch events', () => {
    const list = [person(2, '2026-12-05T10:00:10Z')];
    expect(
      applyLocationEvent(list, {
        owner_id: 'a',
        location: { ...list[0]!.location, observed_at: '2026-12-05T10:00:00Z' },
      })![0]!.location!.observed_at,
    ).toBe('2026-12-05T10:00:10Z');
    expect(
      applyLocationEvent(list, {
        owner_id: 'a',
        location: { ...list[0]!.location, epoch: 1, observed_at: '2026-12-05T11:00:00Z' },
      })![0]!.location!.epoch,
    ).toBe(2);
  });

  it('a newer epoch wins even with an older timestamp (scope changed)', () => {
    const list = [person(1, '2026-12-05T10:00:10Z')];
    const next = applyLocationEvent(list, {
      owner_id: 'a',
      location: { ...list[0]!.location, scope: 'approximate', epoch: 2, observed_at: '2026-12-05T10:00:00Z' },
    });
    expect(next![0]!.location!.scope).toBe('approximate');
  });

  it('removes revoked owners', () => {
    expect(applyRevocation([person(1, '2026-12-05T10:00:00Z')], 'a')).toEqual([]);
  });
});
