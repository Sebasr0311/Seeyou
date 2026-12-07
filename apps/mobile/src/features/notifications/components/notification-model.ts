import type { AppNotification } from '@/core/api/types';

export function isNotificationResourceId(value: string | null): value is string {
  return value !== null && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function groupNotifications(
  items: AppNotification[],
  now: Date,
): { key: 'today' | 'earlier'; data: AppNotification[] }[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const sections: { key: 'today' | 'earlier'; data: AppNotification[] }[] = [
    { key: 'today', data: [] },
    { key: 'earlier', data: [] },
  ];
  const sorted = [...items].sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
  for (const item of sorted) {
    const timestamp = Date.parse(item.created_at);
    const index = timestamp >= today.getTime() && timestamp < tomorrow.getTime() ? 0 : 1;
    sections[index]?.data.push(item);
  }
  return sections.filter((section) => section.data.length > 0);
}
