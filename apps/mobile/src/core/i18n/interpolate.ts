/**
 * Minimal template engine for UI copy:
 * - `{name}` inserts a variable.
 * - `{count|one|other}` picks a plural form (singular only when count is exactly 1).
 */
export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (match, key: string, one?: string, other?: string) => {
    if (!(key in vars)) return match;
    if (one === undefined || other === undefined) return String(vars[key]);
    return Number(vars[key]) === 1 ? one : other;
  });
}
