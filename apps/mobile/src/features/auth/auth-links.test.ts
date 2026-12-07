import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-linking', () => ({
  createURL: (path: string, opts?: { queryParams?: Record<string, string> }) =>
    `seeyou://${path}${opts?.queryParams ? `?${new URLSearchParams(opts.queryParams)}` : ''}`,
}));

const { authErrorKey, authRedirect, signUpErrorKey } = await import('./auth-links');

describe('authErrorKey', () => {
  it('keeps unknown-email and wrong-password indistinguishable', () => {
    expect(authErrorKey({ status: 400, code: 'invalid_credentials' })).toBe('errCredentials');
  });
  it('explains unconfirmed emails', () => {
    expect(authErrorKey({ status: 400, code: 'email_not_confirmed' })).toBe('errEmailNotConfirmed');
  });
  it('explains server-side password rejections', () => {
    expect(authErrorKey({ status: 422, code: 'weak_password' })).toBe('errPassword');
  });
  it('surfaces rate limits', () => {
    expect(authErrorKey({ status: 429, code: 'over_request_rate_limit' })).toBe('errRateLimited');
  });
  it('falls back to a generic message', () => {
    expect(authErrorKey({ status: 500, code: 'unexpected_failure' })).toBe('errGeneric');
    expect(authErrorKey(null)).toBe('errGeneric');
  });
});

describe('authRedirect', () => {
  it('points email links back into the app', () => {
    expect(authRedirect('reset')).toBe('seeyou://auth-callback?next=reset');
  });
});

describe('signUpErrorKey', () => {
  it('only surfaces rate limits and password rejections', () => {
    expect(signUpErrorKey('errPassword')).toBe('errPassword');
    expect(signUpErrorKey('errRateLimited')).toBe('errRateLimited');
    expect(signUpErrorKey('errCredentials')).toBe('errGeneric');
  });
});
