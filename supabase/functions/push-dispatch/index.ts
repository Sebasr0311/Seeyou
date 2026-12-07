// Drains public.outbox and delivers push notifications through the Expo Push API.
// Invoked by pg_cron (see migration 20261205000004_schedules.sql) with a shared secret
// that is checked against Vault.
// Payloads are minimal: a generic title/body plus type + resource id. Never coordinates.
// Rows of kind 'checkin' are silent wake pings for one device (presence): no title/body,
// content-available so the OS wakes the app's background notification task.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH = 100;
const MAX_ATTEMPTS = 6;
const SAFETY_TYPES = new Set(['sos', 'sos_ack', 'account_security']);

type Row = {
  id: number;
  attempts: number;
  kind: 'notification' | 'checkin';
  device_id: string | null;
  notification: {
    id: string;
    recipient_id: string;
    type: string;
    resource_id: string | null;
    title: string;
    body: string;
  } | null;
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const given = req.headers.get('x-dispatch-secret') ?? '';
  if (!given) return new Response('forbidden', { status: 403 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // The secret lives only in Vault (see migration 20261207000003_dispatch_secret.sql).
  const { data: allowed } = await admin.rpc('verify_dispatch_secret', { p_secret: given });
  if (allowed !== true) return new Response('forbidden', { status: 403 });

  const { data: rows, error } = await admin
    .from('outbox')
    .select('id, attempts, kind, device_id, notification:notifications(id, recipient_id, type, resource_id, title, body)')
    .is('sent_at', null)
    .lte('next_attempt_at', new Date().toISOString())
    .lt('attempts', MAX_ATTEMPTS)
    .order('next_attempt_at')
    .limit(BATCH)
    .returns<Row[]>();
  if (error) {
    console.error('outbox query failed', error.message);
    return new Response(JSON.stringify({ error: 'outbox_unavailable' }), { status: 500 });
  }
  if (!rows?.length) return Response.json({ sent: 0 });

  const recipients = [...new Set(rows.map((r) => r.notification?.recipient_id).filter(Boolean))] as string[];
  const { data: devices } = await admin
    .from('devices')
    .select('id, user_id, push_token')
    .in('user_id', recipients)
    .is('revoked_at', null)
    .not('push_token', 'is', null);
  const pingIds = [...new Set(rows.filter((r) => r.kind === 'checkin' && r.device_id).map((r) => r.device_id!))];
  const { data: pingDevices } = pingIds.length
    ? await admin
        .from('devices')
        .select('id, push_token')
        .in('id', pingIds)
        .is('revoked_at', null)
        .not('push_token', 'is', null)
    : { data: [] as { id: string; push_token: string }[] };
  const pingTokens = new Map((pingDevices ?? []).map((d) => [d.id, d.push_token as string]));

  const tokensByUser = new Map<string, { id: string; token: string }[]>();
  for (const d of devices ?? []) {
    const list = tokensByUser.get(d.user_id) ?? [];
    list.push({ id: d.id, token: d.push_token });
    tokensByUser.set(d.user_id, list);
  }

  const messages: {
    to: string;
    title?: string;
    body?: string;
    data: Record<string, string | null>;
    sound?: string;
    priority: string;
    channelId?: string;
    _contentAvailable?: boolean;
  }[] = [];
  const owners: { outboxId: number; deviceId: string }[] = [];
  const noDevice: number[] = [];

  for (const r of rows) {
    if (r.kind === 'checkin') {
      const token = r.device_id ? pingTokens.get(r.device_id) : undefined;
      if (!token) {
        noDevice.push(r.id);
        continue;
      }
      // Silent data-only push: never shown, only wakes the app to check in.
      messages.push({ to: token, data: { type: 'checkin' }, priority: 'high', _contentAvailable: true });
      owners.push({ outboxId: r.id, deviceId: r.device_id! });
      continue;
    }
    const n = r.notification;
    const targets = n ? (tokensByUser.get(n.recipient_id) ?? []) : [];
    if (!n || targets.length === 0) {
      noDevice.push(r.id);
      continue;
    }
    const safety = SAFETY_TYPES.has(n.type);
    for (const t of targets) {
      messages.push({
        to: t.token,
        title: n.title,
        body: n.body,
        data: {
          type: n.type,
          resource_id: n.resource_id,
          notification_id: n.id,
        },
        sound: 'default',
        priority: safety ? 'high' : 'default',
        channelId: safety ? 'safety' : 'default',
      });
      owners.push({ outboxId: r.id, deviceId: t.id });
    }
  }

  // Rows without a reachable device are done: the in-app inbox still has them.
  if (noDevice.length) {
    await admin
      .from('outbox')
      .update({ sent_at: new Date().toISOString(), last_error: 'no_device' })
      .in('id', noDevice);
  }

  const failed = new Map<number, string>();
  const delivered = new Set<number>();
  const deadTokens: string[] = [];

  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(chunk),
      });
      const json = await res.json();
      const tickets: { status: string; details?: { error?: string } }[] = json?.data ?? [];
      chunk.forEach((_, j) => {
        const owner = owners[i + j]!;
        const ticket = tickets[j];
        if (ticket?.status === 'ok') delivered.add(owner.outboxId);
        else {
          if (ticket?.details?.error === 'DeviceNotRegistered') deadTokens.push(owner.deviceId);
          failed.set(owner.outboxId, ticket?.details?.error ?? `http_${res.status}`);
        }
      });
    } catch (e) {
      chunk.forEach((_, j) => failed.set(owners[i + j]!.outboxId, String(e).slice(0, 200)));
    }
  }

  if (deadTokens.length) await admin.from('devices').update({ push_token: null }).in('id', deadTokens);

  const now = Date.now();
  const sentIds = [...delivered];
  if (sentIds.length)
    await admin
      .from('outbox')
      .update({ sent_at: new Date(now).toISOString(), last_error: null })
      .in('id', sentIds);

  // Retry only rows with no successful delivery on any device; exponential backoff with jitter.
  for (const r of rows) {
    if (delivered.has(r.id) || !failed.has(r.id)) continue;
    const delay = Math.min(30 * 60_000, 15_000 * 2 ** r.attempts) * (0.8 + Math.random() * 0.4);
    await admin
      .from('outbox')
      .update({
        attempts: r.attempts + 1,
        next_attempt_at: new Date(now + delay).toISOString(),
        last_error: failed.get(r.id),
      })
      .eq('id', r.id);
  }

  return Response.json({
    sent: sentIds.length,
    failed: [...failed.keys()].filter((k) => !delivered.has(k)).length,
    skipped: noDevice.length,
  });
});
