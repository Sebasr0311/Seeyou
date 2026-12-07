import { describe, expect, it } from 'vitest';
import { circleIdSchema, selectedCircleMembers, toggleCircleMember } from './domain';

describe('circle input boundaries', () => {
  it('accepts a single UUID route parameter', () => {
    expect(circleIdSchema.safeParse('123e4567-e89b-42d3-a456-426614174000').success).toBe(true);
  });
  it.each([undefined, ['123e4567-e89b-42d3-a456-426614174000'], '', '../settings', 'not-a-circle'])(
    'rejects malformed or repeated route parameters: %s',
    (value) => {
      expect(circleIdSchema.safeParse(value).success).toBe(false);
    },
  );
  it('removes stale or duplicated contact selections without adding contacts', () => {
    expect(selectedCircleMembers(['a', 'b', 'a', 'removed'], [{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toEqual([
      'a',
      'b',
    ]);
  });
  it('toggles membership selections without mutating the input', () => {
    const selected = ['a'];
    expect(toggleCircleMember(selected, 'b')).toEqual(['a', 'b']);
    expect(toggleCircleMember(selected, 'a')).toEqual([]);
    expect(selected).toEqual(['a']);
  });
});
