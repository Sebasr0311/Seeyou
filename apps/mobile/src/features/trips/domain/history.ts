import type { HistoryPoint } from '@/core/api/types';
import { distanceMeters, isValidCoordinate } from '@/features/location/domain/geo';

export const HISTORY_GAP_MS = 10 * 60_000;

/** Sort a copy, reject malformed samples, and never bridge capture gaps. */
export function historySegments(points: readonly HistoryPoint[]): HistoryPoint[][] {
  const ordered = points
    .filter(
      (p) => Number.isFinite(Date.parse(p.observed_at)) && isValidCoordinate({ latitude: p.lat, longitude: p.lng }),
    )
    .slice()
    .sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  const segments: HistoryPoint[][] = [];
  for (const point of ordered) {
    const segment = segments[segments.length - 1];
    const previous = segment?.[segment.length - 1];
    if (!segment || !previous || Date.parse(point.observed_at) - Date.parse(previous.observed_at) > HISTORY_GAP_MS)
      segments.push([point]);
    else segment.push(point);
  }
  return segments;
}

export function historyStats(segments: readonly (readonly HistoryPoint[])[]) {
  let distance = 0;
  let movingMs = 0;
  let count = 0;
  for (const segment of segments) {
    count += segment.length;
    for (let i = 1; i < segment.length; i++) {
      const a = segment[i - 1]!;
      const b = segment[i]!;
      const elapsed = Date.parse(b.observed_at) - Date.parse(a.observed_at);
      if (elapsed <= 0 || elapsed > HISTORY_GAP_MS) continue;
      distance += distanceMeters({ latitude: a.lat, longitude: a.lng }, { latitude: b.lat, longitude: b.lng });
      // Unknown speed/activity is not evidence of motion. Do not infer movement from GPS drift.
      if (
        ['WALKING', 'RUNNING', 'CYCLING', 'IN_VEHICLE'].includes(a.activity) ||
        (a.speed_mps !== null && a.speed_mps > 0.5)
      )
        movingMs += elapsed;
    }
  }
  return { distance, movingMs, count };
}
