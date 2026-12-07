import type { Contact, Grant } from '@/core/api/types';

/** Accent- and case-insensitive normalisation for local search. */
export function normalizeSearch(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function filterContacts(list: Contact[], query: string): Contact[] {
  const q = normalizeSearch(query);
  if (!q) return list;
  return list.filter((c) => normalizeSearch(c.display_name).includes(q));
}

/** An outgoing grant only counts when active, unexpired and not "none". */
export function isOutgoingActive(g: Grant | null, now: number): boolean {
  if (!g || g.status !== 'active' || g.location_scope === 'none') return false;
  return g.expires_at == null || Date.parse(g.expires_at) > now;
}

/** Contacts sharing with me first, then mutuals, then alphabetical. */
export function sortContacts(list: Contact[], now: number): Contact[] {
  const score = (c: Contact) => (c.incoming?.active ? 0 : 2) + (isOutgoingActive(c.outgoing, now) ? 0 : 1);
  return [...list].sort((a, b) => score(a) - score(b) || a.display_name.localeCompare(b.display_name));
}

export const DURATIONS = [15, 60, 480, null] as const;
export type DurationChoice = (typeof DURATIONS)[number];

/** Maps an existing grant to the closest duration option (for the editor). */
export function durationFromGrant(g: Grant | null, now: number): DurationChoice {
  if (!g?.expires_at) return null;
  const left = (Date.parse(g.expires_at) - now) / 60_000;
  if (left <= 15) return 15;
  if (left <= 60) return 60;
  return 480;
}
