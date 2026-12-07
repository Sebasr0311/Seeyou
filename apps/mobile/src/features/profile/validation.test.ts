import { describe, expect, it } from 'vitest';
import { confirmsAccountDeletion, isJpeg, isValidDisplayName } from './validation';

describe('display name validation', () => {
  it('accepts trimmed names from 1 through 40 characters', () => {
    expect(isValidDisplayName(' A ')).toBe(true);
    expect(isValidDisplayName('A'.repeat(40))).toBe(true);
    expect(isValidDisplayName(' María José ')).toBe(true);
  });
  it('rejects empty, whitespace-only, and overlong names', () => {
    expect(isValidDisplayName('')).toBe(false);
    expect(isValidDisplayName(' \n\t ')).toBe(false);
    expect(isValidDisplayName('A'.repeat(41))).toBe(false);
  });
});

describe('account deletion confirmation', () => {
  it('requires an exact localized word', () => {
    expect(confirmsAccountDeletion('DELETE', 'DELETE')).toBe(true);
    expect(confirmsAccountDeletion('ELIMINAR', 'ELIMINAR')).toBe(true);
    expect(confirmsAccountDeletion('delete', 'DELETE')).toBe(false);
    expect(confirmsAccountDeletion(' DELETE ', 'DELETE')).toBe(false);
    expect(confirmsAccountDeletion('', '')).toBe(false);
  });
});

describe('JPEG detection', () => {
  it('accepts the JPEG signature', () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]).buffer)).toBe(true);
  });
  it('rejects empty, truncated, PNG, and HEIC bytes', () => {
    for (const bytes of [[], [0xff], [0xff, 0xd8], [0x89, 0x50, 0x4e, 0x47], [0, 0, 0, 24]]) {
      expect(isJpeg(new Uint8Array(bytes).buffer)).toBe(false);
    }
  });
});
