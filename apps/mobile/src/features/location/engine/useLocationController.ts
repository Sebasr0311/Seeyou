import * as Location from 'expo-location';
import { MotionActivityConfidence, MotionActivityType } from 'expo-location';
import * as Network from 'expo-network';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useActiveTrip, useAudience, useMe, usePlaces } from '@/core/api/hooks';
import { useSession } from '@/features/auth/session-store';
import type { Activity } from '../domain/types';
import {
  flush,
  maybeArmStationaryRegion,
  onConsentChanged,
  permissionLevel,
  readIntent,
  reportOsActivity,
  setLiveTrip,
  startEngine,
  stopEngine,
} from './location-engine';

const MODE_TO_ACTIVITY: Record<string, { activity: Activity; vehicle: 'CAR' | 'MOTORCYCLE' | 'BUS' | null }> = {
  car: { activity: 'IN_VEHICLE', vehicle: 'CAR' },
  motorcycle: { activity: 'IN_VEHICLE', vehicle: 'MOTORCYCLE' },
  bus: { activity: 'IN_VEHICLE', vehicle: 'BUS' },
  bicycle: { activity: 'CYCLING', vehicle: null },
  walking: { activity: 'WALKING', vehicle: null },
};

function mapMotion(a: Location.MotionActivityObject): { activity: Activity; confidence: number | null } {
  const order: [MotionActivityType, Activity][] = [
    [MotionActivityType.Automotive, 'IN_VEHICLE'],
    [MotionActivityType.Cycling, 'CYCLING'],
    [MotionActivityType.Running, 'RUNNING'],
    ['walking' as MotionActivityType, 'WALKING'],
    ['stationary' as MotionActivityType, 'STILL'],
  ];
  for (const [type, activity] of order) {
    const st = a.activities[type];
    if (st?.detected) {
      const c =
        st.confidence === MotionActivityConfidence.High
          ? 0.9
          : st.confidence === MotionActivityConfidence.Medium
            ? 0.65
            : 0.35;
      return { activity, confidence: c };
    }
  }
  return { activity: 'UNKNOWN', confidence: null };
}

/**
 * Derives whether capture has a purpose (spec §17) from server state and starts or
 * stops the engine accordingly. Purpose = active audience (not paused) OR history
 * enabled OR active trip OR the user is the subject of an active place alert.
 */
export function useLocationController() {
  const signedIn = useSession((s) => s.status === 'signed_in');
  const userId = useSession((s) => s.userId);
  const me = useMe();
  const audience = useAudience();
  const trip = useActiveTrip();
  const places = usePlaces();
  const motionSub = useRef<Location.LocationSubscription | null>(null);

  const paused = me.data?.settings.sharing_paused ?? false;
  const historyEnabled = me.data?.settings.history_enabled ?? false;
  const captureEpoch = me.data?.settings.capture_epoch;
  const hasAudience = (audience.data?.length ?? 0) > 0;
  const hasTrip = !!trip.data;
  const subjectOfAlerts = (places.data ?? []).some((p) =>
    p.rules.some((r) => r.status === 'active' && r.subject_id === userId),
  );
  const loaded = me.isSuccess && audience.isSuccess && trip.isSuccess;
  const purpose = (!paused && (hasAudience || subjectOfAlerts)) || historyEnabled || hasTrip;

  useEffect(() => {
    if (captureEpoch != null) void onConsentChanged(captureEpoch);
  }, [captureEpoch]);

  useEffect(() => {
    if (!signedIn) {
      void stopEngine({ purge: true });
      return;
    }
    if (!loaded) return;
    if (purpose) void startEngine();
    else void stopEngine({ purge: true });
  }, [signedIn, loaded, purpose]);

  // Live trip profile follows the active trip and expires with it.
  const tripExpires = trip.data ? new Date(trip.data.expires_at).getTime() : null;
  const tripMode = trip.data?.mode_label;
  useEffect(() => {
    if (!loaded) return;
    const mode = tripMode ? MODE_TO_ACTIVITY[tripMode] : undefined;
    void setLiveTrip(tripExpires, tripExpires && mode ? { ...mode, until: tripExpires } : null);
  }, [loaded, tripExpires, tripMode]);

  // Foreground-only motion activity (spec: Core Motion / Activity Recognition) + flush on resume.
  useEffect(() => {
    if (Platform.OS === 'web' || !signedIn) return;
    let cancelled = false;
    const startMotion = async () => {
      try {
        const perm = await Location.getMotionActivityPermissionsAsync();
        if (perm.status !== 'granted' || cancelled) return;
        motionSub.current = await Location.watchMotionActivityAsync((a) => {
          const m = mapMotion(a);
          reportOsActivity(m.activity, m.confidence);
        });
      } catch {
        // Motion APIs are optional context; absence must not break capture.
      }
    };
    void startMotion();
    const sub = AppState.addEventListener('change', async (s) => {
      if (!readIntent().enabled) return;
      if (s === 'active') {
        if ((await permissionLevel()) === 'none') await stopEngine();
        void flush(true, 'always');
      } else if (s === 'background') {
        // Re-promise the next check-in for background cadence (iOS: 1 h) before a
        // possible suspension, and leave an exit region armed if we are at rest.
        void flush(true, 'always');
        void maybeArmStationaryRegion();
      }
    });
    // Upload the offline backlog as soon as connectivity returns, even when the
    // device is stationary and no new fix would otherwise trigger a flush.
    let wasOnline = true;
    const net = Network.addNetworkStateListener(({ isConnected, isInternetReachable }) => {
      const online = !!isConnected && isInternetReachable !== false;
      if (online && !wasOnline && readIntent().enabled) void flush(true, 'always');
      wasOnline = online;
    });
    return () => {
      cancelled = true;
      sub.remove();
      net.remove();
      motionSub.current?.remove();
      motionSub.current = null;
    };
  }, [signedIn]);
}
