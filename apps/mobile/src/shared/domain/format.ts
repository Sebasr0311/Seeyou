/** Presentation helpers shared across features. Pure functions, unit tested. */

export type Freshness = 'live' | 'delayed' | 'last_known';

/** Spec §08 thresholds: <=30 s live, <=5 min delayed, older = last known. */
export function freshnessOf(observedAt: number, now: number): Freshness {
  const age = now - observedAt;
  if (age <= 30_000) return 'live';
  if (age <= 5 * 60_000) return 'delayed';
  return 'last_known';
}

export type Units = 'metric' | 'imperial';

export function formatDistance(meters: number, units: Units = 'metric'): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (units === 'imperial') {
    const miles = meters / 1609.344;
    if (miles < 0.1) return `${Math.round(meters * 3.28084)} ft`;
    return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
  }
  if (meters < 1000) return `${Math.max(1, Math.round(meters / 10) * 10)} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/** Returns null when speed is unknown — callers must render "unavailable", never 0. */
export function formatSpeed(mps: number | null | undefined, units: Units = 'metric'): string | null {
  if (mps == null || !Number.isFinite(mps) || mps < 0) return null;
  if (units === 'imperial') return `${Math.round(mps * 2.236_936)} mph`;
  return `${Math.round(mps * 3.6)} km/h`;
}

export function formatRelativeTime(timestamp: number, now: number, lang: 'es' | 'en' = 'en'): string {
  const s = Math.max(0, Math.round((now - timestamp) / 1000));
  const es = lang === 'es';
  if (s < 10) return es ? 'ahora' : 'just now';
  let v: string;
  if (s < 60) v = `${s} s`;
  else if (s < 3600) v = `${Math.floor(s / 60)} min`;
  else if (s < 86_400) v = `${Math.floor(s / 3600)} h`;
  else v = `${Math.floor(s / 86_400)} d`;
  return es ? `hace ${v}` : `${v} ago`;
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60_000));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

let clockLocale = 'es-CO';

/** Sets the BCP-47 locale used by formatClock (kept in sync with the app language). */
export function setClockLocale(locale: string): void {
  clockLocale = locale;
}

export function formatClock(ts: number, locale: string = clockLocale): string {
  // Non-breaking spaces keep "11:21 p. m." on one line instead of wrapping as "11:21 p." / "m.".
  return new Date(ts)
    .toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
    .replace(/[ \u202f]/g, '\u00a0');
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]![0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Normalises user-entered invite codes: strips separators, uppercases. */
export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function isPlausibleInviteCode(raw: string): boolean {
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/.test(normalizeInviteCode(raw));
}

/** Extracts an invite code from a scanned QR payload or deep link. */
export function extractInviteCode(payload: string): string | null {
  const trimmed = payload.trim();
  const match = trimmed.match(/(?:[?&]code=|\/(?:invite|join)\/)([A-Za-z0-9-]{10,11})/);
  const candidate = match ? match[1]! : trimmed;
  return isPlausibleInviteCode(candidate) ? normalizeInviteCode(candidate) : null;
}
