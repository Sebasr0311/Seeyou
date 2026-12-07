import { distanceMeters } from './geo';
import type { PowerProfile } from './types';

/**
 * iOS suspends a backgrounded app that stops moving, so time-based fixes and the
 * presence check-in stop too. A single exit region around the resting position lets
 * the OS relaunch the app as soon as the person leaves.
 */
export const STATIONARY_REGION_ID = 'seeyou-stationary';
const MIN_RADIUS_M = 150;

export interface RegionFix {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

export interface ArmedRegion {
  latitude: number;
  longitude: number;
  radius: number;
}

export function stationaryRegion(fix: RegionFix) {
  return {
    identifier: STATIONARY_REGION_ID,
    latitude: fix.latitude,
    longitude: fix.longitude,
    radius: Math.max(MIN_RADIUS_M, 2 * (fix.accuracy ?? 0)),
    notifyOnEnter: false,
    notifyOnExit: true,
  };
}

/** Arm (or re-arm) when stationary on iOS and the current fix is not inside the armed region. */
export function shouldArmStationaryRegion(input: {
  platform: string;
  profile: PowerProfile;
  enabled: boolean;
  fix: RegionFix | null;
  armedAt: ArmedRegion | null;
}): boolean {
  if (input.platform !== 'ios' || !input.enabled || !input.fix) return false;
  if (input.profile !== 'stationary') return false;
  if (!input.armedAt) return true;
  return distanceMeters(input.armedAt, input.fix) > input.armedAt.radius;
}
