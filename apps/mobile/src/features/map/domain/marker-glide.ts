/** Pure helpers for gliding a map marker between two fixes. Unit tested. */
import { distanceMeters } from '@/features/location/domain/geo';

export type LngLat = [number, number];

/** Beyond this distance a marker jumps instead of gliding (teleport, stale fix, new trip). */
export const GLIDE_MAX_JUMP_M = 2000;
export const GLIDE_DURATION_MS = 600;

export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/** Linear interpolation of a position; longitude takes the shortest way round. */
export function interpolateLngLat(from: LngLat, to: LngLat, t: number): LngLat {
  if (t <= 0) return from;
  if (t >= 1) return to;
  let dLng = to[0] - from[0];
  if (dLng > 180) dLng -= 360;
  else if (dLng < -180) dLng += 360;
  let lng = from[0] + dLng * t;
  if (lng > 180) lng -= 360;
  else if (lng < -180) lng += 360;
  return [lng, from[1] + (to[1] - from[1]) * t];
}

/** True when the move is real but small enough to animate. */
export function shouldGlide(from: LngLat, to: LngLat, maxMeters: number = GLIDE_MAX_JUMP_M): boolean {
  if (from[0] === to[0] && from[1] === to[1]) return false;
  const d = distanceMeters({ latitude: from[1], longitude: from[0] }, { latitude: to[1], longitude: to[0] });
  return d > 0 && d <= maxMeters;
}

/** [west, south, east, north], as reported by the map viewport. */
export type ViewBounds = [number, number, number, number];

/** True when the point is inside the viewport (unknown viewport counts as visible). */
export function isInBounds(p: LngLat, bounds: ViewBounds | null): boolean {
  if (!bounds) return true;
  const [west, south, east, north] = bounds;
  if (p[1] < south || p[1] > north) return false;
  return west <= east ? p[0] >= west && p[0] <= east : p[0] >= west || p[0] <= east;
}
