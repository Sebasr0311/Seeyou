import { toAppError } from '@/core/supabase/rpc';
import type { safetyStrings } from './strings';

export function safetyError(error: unknown, t: (key: keyof typeof safetyStrings.es) => string): string {
  const code = toAppError(error).code;
  if (code === 'network') return t('network');
  if (code === 'not_authenticated') return t('expired');
  if (code === 'not_found') return t('missing');
  if (code === 'rate_limited') return t('limited');
  if (code === 'not_allowed' || code === 'device_revoked') return t('denied');
  return t('generic');
}
