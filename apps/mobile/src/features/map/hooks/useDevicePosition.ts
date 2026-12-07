import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

export interface DevicePosition {
  latitude: number;
  longitude: number;
}

/**
 * One-shot device position used only to frame the map when the sharing engine
 * has no fix yet (e.g. the user is not sharing with anyone). Never uploads and
 * never prompts: it only reads if foreground permission was already granted.
 */
export function useDevicePosition(enabled: boolean): DevicePosition | null {
  const [pos, setPos] = useState<DevicePosition | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted || cancelled) return;
      const cached = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }).catch(() => null);
      const fix =
        cached ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          mayShowUserSettingsDialog: false,
        }).catch(() => null));
      if (fix && !cancelled) setPos({ latitude: fix.coords.latitude, longitude: fix.coords.longitude });
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return pos;
}
