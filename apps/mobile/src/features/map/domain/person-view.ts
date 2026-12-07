import type { Presence, VisiblePerson } from '@/core/api/types';
import { circlePolygon, distanceMeters } from '@/features/location/domain/geo';
import { freshnessOf, type Freshness } from '@/shared/domain/format';

const PRESENCES: readonly Presence[] = ['online', 'unreachable', 'offline', 'location_off', 'unknown'];

export interface PersonView {
  id: string;
  name: string;
  hue: number;
  avatarPath: string | null;
  lngLat: [number, number] | null;
  approximate: boolean;
  accuracyM: number | null;
  freshness: Freshness | 'none';
  observedAt: number | null;
  /** Last server contact of the person's phone (samples or heartbeat), if known. */
  onlineAt: number | null;
  /** Server-derived presence; the client never infers offline from location age. */
  presence: Presence;
  /** The server pinged the phone and got no answer: no connection or phone off. */
  offline: boolean;
  /** Location services or permission are off on their phone. */
  locationOff: boolean;
  /**
   * Phone keeps checking in but the location is not recent: it simply hasn't moved
   * (at home, charging, asleep). Shown as "not moving since…", never as stale.
   */
  stationary: boolean;
  /** Power saver reported by their phone (only when battery sharing is allowed). */
  powerSaver: boolean;
  /** Straight-line distance from me (metres), null if either point is unknown. */
  distanceM: number | null;
  speedMps: number | null;
  activity: string | null;
  vehicle: string | null;
  activitySource: string | null;
  batteryPct: number | null;
  charging: boolean | null;
  expiresAt: number | null;
  trip: VisiblePerson['trip'];
}

export function toPersonView(
  p: VisiblePerson,
  me: { latitude: number; longitude: number } | null,
  now: number,
): PersonView {
  const loc = p.location;
  const observedAt = loc ? new Date(loc.observed_at).getTime() : null;
  const lngLat: [number, number] | null = loc ? [loc.lng, loc.lat] : null;
  const parsedOnline = p.online_at ? new Date(p.online_at).getTime() : Number.NaN;
  const onlineAt = Number.isFinite(parsedOnline) ? parsedOnline : null;
  const presence: Presence = p.presence && PRESENCES.includes(p.presence) ? p.presence : 'unknown';
  const freshness = observedAt == null ? 'none' : freshnessOf(observedAt, now);
  return {
    id: p.id,
    name: p.display_name,
    hue: p.avatar_hue,
    avatarPath: p.avatar_path,
    lngLat,
    approximate: loc?.scope === 'approximate',
    accuracyM: loc?.accuracy_m ?? null,
    freshness,
    observedAt,
    onlineAt,
    presence,
    offline: presence === 'offline',
    locationOff: presence === 'location_off',
    stationary: presence === 'online' && (freshness === 'delayed' || freshness === 'last_known'),
    powerSaver: p.power_saver === true,
    distanceM: loc && me ? distanceMeters(me, { latitude: loc.lat, longitude: loc.lng }) : null,
    speedMps: loc?.speed_mps ?? null,
    activity: loc?.activity ?? null,
    vehicle: loc?.vehicle ?? null,
    activitySource: loc?.activity_source ?? null,
    batteryPct: loc?.battery_pct ?? null,
    charging: loc?.battery_charging ?? null,
    expiresAt: p.expires_at ? new Date(p.expires_at).getTime() : null,
    trip: p.trip,
  };
}

/** Sort: live first, then by distance, then by name. */
export function sortPeople(list: PersonView[]): PersonView[] {
  const rank = { live: 0, delayed: 1, last_known: 2, none: 3 } as const;
  return [...list].sort(
    (a, b) =>
      rank[a.freshness] - rank[b.freshness] ||
      (a.distanceM ?? Number.POSITIVE_INFINITY) - (b.distanceM ?? Number.POSITIVE_INFINITY) ||
      a.name.localeCompare(b.name),
  );
}

/** GeoJSON accuracy areas in metres (approximate scope rendered as a wide, soft area). */
export function accuracyFeatures(people: PersonView[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: people
      .filter((p) => p.lngLat && p.accuracyM && p.accuracyM >= 15)
      .map((p) => {
        const ring = circlePolygon({ latitude: p.lngLat![1], longitude: p.lngLat![0] }, p.accuracyM!, 48);
        return {
          type: 'Feature' as const,
          id: p.id,
          properties: { approximate: p.approximate ? 1 : 0 },
          geometry: { type: 'Polygon' as const, coordinates: [ring] },
        };
      }),
  };
}
