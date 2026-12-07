import { useEffect } from 'react';
import { registerDevice } from '@/features/location/data/device-registry';
import { useEngineStatus } from '@/features/location/engine/location-engine';
import { getPushToken } from '@/features/notifications/push';
import { useSession } from './session-store';

/** Registers this installation (and its push token, if already permitted) after sign-in. */
export function useDeviceBootstrap() {
  const userId = useSession((s) => s.userId);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const token = await getPushToken(false);
      try {
        const state = await registerDevice(userId, token);
        if (!cancelled) useEngineStatus.setState({ isLocationSource: state.isLocationSource });
      } catch {
        // Retried on next launch; capture stays disabled without a registered device.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);
}
