/** Silent wake ping from the server (push-dispatch, outbox kind 'checkin'). */
const CHECKIN = 'checkin';

function typeOf(value: unknown): string | null {
  if (typeof value === 'string') {
    try {
      return typeOf(JSON.parse(value));
    } catch {
      return null;
    }
  }
  if (value && typeof value === 'object' && 'type' in value) {
    const t = (value as { type: unknown }).type;
    return typeof t === 'string' ? t : null;
  }
  return null;
}

/** True when a background notification task payload is a presence check-in ping. */
export function isCheckInPing(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if ('actionIdentifier' in payload) return false; // a user tapping a notification
  const data = (payload as { data?: Record<string, unknown> }).data;
  if (!data || typeof data !== 'object') return false;
  return [typeOf(data), typeOf(data.dataString), typeOf(data.body)].includes(CHECKIN);
}
