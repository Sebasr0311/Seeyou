import { describe, expect, it } from 'vitest';
import { isCheckInPing } from './wake';

describe('isCheckInPing', () => {
  it('accepts the data payload in its different platform shapes', () => {
    expect(isCheckInPing({ notification: null, data: { type: 'checkin' } })).toBe(true);
    expect(isCheckInPing({ notification: null, data: { dataString: '{"type":"checkin"}' } })).toBe(true);
    expect(isCheckInPing({ notification: null, data: { body: '{"type":"checkin"}' } })).toBe(true);
    expect(isCheckInPing({ notification: null, data: { body: { type: 'checkin' } } })).toBe(true);
  });
  it('ignores other pushes, notification taps and garbage', () => {
    expect(isCheckInPing({ notification: null, data: { type: 'sos' } })).toBe(false);
    expect(isCheckInPing({ notification: null, data: { dataString: 'not json' } })).toBe(false);
    expect(isCheckInPing({ actionIdentifier: 'default', notification: {} })).toBe(false);
    expect(isCheckInPing(null)).toBe(false);
  });
});
