import { api } from '@/core/api/api';
import { queryClient } from '@/core/query/query-client';
import { supabase } from '@/core/supabase/client';
import { readDeviceState } from '@/features/location/data/device-registry';
import { stopEngine } from '@/features/location/engine/location-engine';
import { useSession } from './session-store';

/**
 * Signs this phone out cleanly: stops location capture and purges the encrypted
 * queue, detaches the push token (so the next person using the phone never gets
 * this user's notifications) and drops every cached query.
 */
export async function signOutDevice(opts: { accountDeleted?: boolean } = {}): Promise<void> {
  const userId = useSession.getState().userId;
  await stopEngine({ purge: true }).catch(() => undefined);
  if (!opts.accountDeleted && userId) {
    const deviceId = readDeviceState(userId)?.deviceId;
    if (deviceId) await api.releasePushToken(deviceId).catch(() => undefined);
  }
  // After deleting the account the server session is already gone: only clear it locally.
  const { error } = await supabase.auth.signOut(opts.accountDeleted ? { scope: 'local' } : undefined);
  queryClient.clear();
  if (error && !opts.accountDeleted) throw error;
}
