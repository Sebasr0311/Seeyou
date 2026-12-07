import * as Linking from 'expo-linking';
import type { AuthError } from '@supabase/supabase-js';

/**
 * Where Supabase Auth sends the user back after an email link (PKCE). The route
 * exchanges the one-time code for a session on this same device, so the link
 * only works where it was requested. Add `seeyou://**` to Auth → URL
 * Configuration → Redirect URLs in the Supabase dashboard.
 */
export function authRedirect(next: 'home' | 'reset'): string {
  return Linking.createURL('auth-callback', { queryParams: { next } });
}

/** Maps Supabase Auth errors to copy keys without revealing whether an account exists. */
export function authErrorKey(
  error: Pick<AuthError, 'status' | 'code'> | null | undefined,
): 'errCredentials' | 'errEmailNotConfirmed' | 'errRateLimited' | 'errPassword' | 'errGeneric' {
  if (!error) return 'errGeneric';
  if (error.code === 'email_not_confirmed') return 'errEmailNotConfirmed';
  if (error.code === 'weak_password') return 'errPassword';
  if (error.status === 429 || error.code === 'over_request_rate_limit' || error.code === 'over_email_send_rate_limit')
    return 'errRateLimited';
  if (error.status === 400 || error.code === 'invalid_credentials') return 'errCredentials';
  return 'errGeneric';
}

/**
 * Sign-up and password reset only surface rate limits and password-policy rejections;
 * everything else stays generic so the screens never reveal whether an account exists.
 */
export function signUpErrorKey(
  key: ReturnType<typeof authErrorKey>,
): 'errRateLimited' | 'errPassword' | 'errGeneric' {
  return key === 'errRateLimited' || key === 'errPassword' ? key : 'errGeneric';
}
