import { supabase } from './client';

/** Stable error codes surfaced to the UI. Raw server messages are never shown. */
export type AppErrorCode =
  | 'not_authenticated'
  | 'invitation_invalid'
  | 'rate_limited'
  | 'not_connected'
  | 'not_allowed'
  | 'device_revoked'
  | 'not_found'
  | 'invalid_input'
  | 'network'
  | 'unknown';

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'AppError';
  }
}

const KNOWN: Record<string, AppErrorCode> = {
  not_authenticated: 'not_authenticated',
  invitation_invalid: 'invitation_invalid',
  rate_limited: 'rate_limited',
  not_connected: 'not_connected',
  not_allowed: 'not_allowed',
  device_revoked: 'device_revoked',
  device_not_found: 'not_found',
  place_not_found: 'not_found',
  rule_not_found: 'not_found',
  trip_not_found: 'not_found',
  sos_not_found: 'not_found',
  invalid_duration: 'invalid_input',
  invalid_coordinates: 'invalid_input',
  invalid_target: 'invalid_input',
  too_many_places: 'rate_limited',
  too_many_circles: 'rate_limited',
  batch_too_large: 'invalid_input',
  invalid_batch: 'invalid_input',
};

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = err as { message?: string; code?: string } | null;
  const msg = e?.message ?? '';
  for (const key of Object.keys(KNOWN)) {
    if (msg.includes(key)) return new AppError(KNOWN[key]!);
  }
  if (/fetch|network|timeout|Failed to/i.test(msg)) return new AppError('network');
  if (e?.code === 'PGRST301' || /JWT/i.test(msg)) return new AppError('not_authenticated');
  return new AppError('unknown');
}

/** Typed RPC call. Throws AppError. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) throw toAppError(error);
  return data as T;
}
