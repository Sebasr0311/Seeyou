import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { permissionLevel } from '@/features/location/engine/location-engine';

export function useDeviceDiagnostics() {
  const query = useQuery({
    queryKey: ['device-diagnostics'],
    queryFn: async () => {
      const [location, network, notifications, motion] = await Promise.all([
        permissionLevel(),
        Network.getNetworkStateAsync(),
        Platform.OS === 'web' ? Promise.resolve(null) : Notifications.getPermissionsAsync(),
        Platform.OS === 'web' ? Promise.resolve(null) : Location.getMotionActivityPermissionsAsync(),
      ]);
      return {
        location,
        network,
        notifications: notifications?.status ?? 'unavailable',
        motion: motion?.status ?? 'unavailable',
      };
    },
    refetchInterval: 30_000,
    retry: false,
  });
  const { refetch } = query;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refetch();
    });
    return () => sub.remove();
  }, [refetch]);
  return query;
}

export function useDiagnosticClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return now;
}
