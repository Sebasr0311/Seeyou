import { describe, expect, it } from 'vitest';
import { fieldErrors, passwordChecks, passwordSchema, signUpSchema } from './validation';

const valid = { name: 'Ana', email: 'Ana@Example.com ', password: 'abcdefgh12', adult: true, terms: true };

describe('signUpSchema', () => {
  it('accepts a valid payload and normalises email', () => {
    const r = signUpSchema.parse(valid);
    expect(r.email).toBe('ana@example.com');
  });

  it('flags weak passwords, missing consent and empty names', () => {
    expect(fieldErrors(signUpSchema, { ...valid, password: 'short1' })).toHaveProperty('password');
    expect(fieldErrors(signUpSchema, { ...valid, password: 'onlyletterslong' })).toHaveProperty('password');
    expect(fieldErrors(signUpSchema, { ...valid, adult: false })).toHaveProperty('adult');
    expect(fieldErrors(signUpSchema, { ...valid, terms: false })).toHaveProperty('terms');
    expect(fieldErrors(signUpSchema, { ...valid, name: '   ' })).toHaveProperty('name');
    expect(fieldErrors(signUpSchema, { ...valid, email: 'nope' })).toHaveProperty('email');
  });
});

describe('passwordChecks', () => {
  it('reports each missing rule so the UI can say what is missing', () => {
    expect(passwordChecks('abc')).toEqual({ length: false, letter: true, digit: false });
    expect(passwordChecks('1234567890')).toEqual({ length: true, letter: false, digit: true });
    expect(passwordChecks('clave12345')).toEqual({ length: true, letter: true, digit: true });
  });
  it('agrees with the schema used on submit', () => {
    for (const pw of ['abc', 'soloLetras', '1234567890', 'clave12345', 'Ñandú12345']) {
      const c = passwordChecks(pw);
      expect(passwordSchema.safeParse(pw).success).toBe(c.length && c.letter && c.digit);
    }
  });
  it('does not require symbols', () => {
    expect(passwordSchema.safeParse('sinsimbolos1').success).toBe(true);
  });
});
