import { describe, expect, it } from 'vitest';
import type { AppNotification } from '@/core/api/types';
import { groupNotifications, isNotificationResourceId } from './notification-model';

function notification(id: string, created_at: string): AppNotification {
  return {
    id,
    created_at,
    type: 'sos',
    title: 'Test',
    body: '',
    resource_id: null,
    actor_id: null,
    actor_hue: null,
    read_at: null,
  };
}

describe('notification grouping', () => {
  it('groups by local calendar day and sorts newest first without mutating input', () => {
    const now = new Date(2026, 11, 6, 12);
    const old = notification('old', new Date(2026, 11, 5, 23, 59).toISOString());
    const early = notification('early', new Date(2026, 11, 6, 0, 0).toISOString());
    const late = notification('late', new Date(2026, 11, 6, 11).toISOString());
    const items = [old, early, late];
    expect(groupNotifications(items, now)).toEqual([
      { key: 'today', data: [late, early] },
      { key: 'earlier', data: [old] },
    ]);
    expect(items).toEqual([old, early, late]);
  });
  it('omits empty sections and safely handles invalid timestamps', () => {
    expect(groupNotifications([], new Date())).toEqual([]);
    const invalid = notification('invalid', 'not-a-date');
    expect(groupNotifications([invalid], new Date())).toEqual([{ key: 'earlier', data: [invalid] }]);
  });
});

describe('notification resource validation', () => {
  it('accepts valid UUIDs and rejects route fragments and missing ids', () => {
    expect(isNotificationResourceId('f4f74610-3587-4d50-a188-4c488b41018f')).toBe(true);
    for (const id of [null, '', '../settings', '/sos/123', 'invalid']) expect(isNotificationResourceId(id)).toBe(false);
  });
});
