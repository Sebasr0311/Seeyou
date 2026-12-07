#!/usr/bin/env node
// Seeds the LOCAL Supabase stack with two connected accounts for the Maestro UI flows.
// Never point this at production: it needs the local service-role key and refuses any
// URL that is not localhost / 10.0.2.2 / 127.0.0.1.
//
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... node e2e/seed.mjs
import { createClient } from '@supabase/supabase-js';
import { randomUUID, createHash } from 'node:crypto';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!anon || !service) throw new Error('Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (npx supabase status).');
if (!/^https?:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2)(:\d+)?/.test(url))
  throw new Error(`Refusing non-local URL ${url}`);

export const PASSWORD = 'SeeyouE2E2026';
export const USERS = [
  { email: 'ana@e2e.test', name: 'Ana E2E' },
  { email: 'beto@e2e.test', name: 'Beto E2E' },
];

const admin = createClient(url, service, { auth: { persistSession: false } });

async function ensureUser({ email, name }) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existing = data?.users.find((u) => u.email === email);
  if (existing) await admin.auth.admin.deleteUser(existing.id);
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: name, consent_version: '2026-12' },
  });
  if (error) throw error;
  return created.user;
}

async function signedIn(email) {
  const client = createClient(url, anon, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

async function rpc(client, fn, args = {}) {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

const [ana, beto] = await Promise.all(USERS.map(ensureUser));
const anaC = await signedIn(USERS[0].email);
const betoC = await signedIn(USERS[1].email);

// Beto invites Ana, Ana accepts.
const inv = await rpc(betoC, 'create_invitation');
await rpc(anaC, 'accept_invitation', { p_code: inv.code });

// Beto shares precise location with Ana and uploads one fresh fix (Valledupar).
const dev = await rpc(betoC, 'register_device', {
  p_installation_hash: createHash('sha256').update(`seed-${beto.id}`).digest('hex'),
  p_platform: 'android',
  p_model: 'seed',
  p_app_version: 'e2e',
  p_push_token: null,
});
await rpc(betoC, 'set_sharing_grant', {
  p_viewer: ana.id,
  p_scope: 'precise',
  p_speed: true,
  p_activity: true,
  p_battery: true,
  p_eta: true,
  p_duration_minutes: null,
});
await rpc(betoC, 'ingest_locations', {
  p_device_id: dev.device_id,
  p_source_epoch: dev.source_epoch,
  p_samples: [
    {
      sample_id: randomUUID(),
      sequence: Date.now(),
      observed_at: new Date().toISOString(),
      latitude: 10.4631,
      longitude: -73.2532,
      horizontal_accuracy_m: 10,
      speed_mps: 1.2,
      activity: 'WALKING',
      activity_source: 'OS',
      battery_pct: 72,
    },
  ],
});

// A fresh invitation from Beto that the join flow can accept (Ana is already connected,
// so a third account would be needed to accept it; the flow checks the preview screen).
const joinCode = (await rpc(betoC, 'create_invitation')).code;
console.log(JSON.stringify({ ana: ana.id, beto: beto.id, joinCode }));
