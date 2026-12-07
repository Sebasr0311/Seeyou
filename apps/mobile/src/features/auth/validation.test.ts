import { describe, expect, it } from 'vitest';
import { fieldErrors, signUpSchema } from './validation';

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
