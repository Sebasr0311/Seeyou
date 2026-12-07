import { z } from 'zod';

export const circleIdSchema = z.string().uuid();

/** Drop stale contact selections before sending membership changes. */
export function selectedCircleMembers(selected: readonly string[], available: readonly { id: string }[]): string[] {
  const contacts = new Set(available.map((contact) => contact.id));
  return [...new Set(selected)].filter((id) => contacts.has(id));
}

export function toggleCircleMember(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id];
}
