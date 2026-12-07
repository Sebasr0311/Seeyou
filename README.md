# Seeyou

Seeyou is private, consent-first live location sharing for iOS and Android. Each person chooses who sees them, how precisely (exact or a ~2 km area) and for how long. They can pause or revoke at any time.

> "Seeyou" is a working name. Check the trademark before you publish.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| App | Expo SDK 58, React Native 0.88, TypeScript, Expo Router, React Compiler | One codebase, typed routes, native modules through config plugins |
| Maps | MapLibre React Native and OpenFreeMap tiles | Open source, no API key, no per-load billing |
| Server | Supabase: Postgres, PostGIS, Auth (PKCE), private Realtime Broadcast, Edge Functions, pg_cron | Row-level security everywhere, and the security logic lives in SQL |
| State | TanStack Query (server state), Zustand (client state) | Clear split between cache and UI state |
| Local data | SQLCipher (encrypted upload queue), SecureStore (session, keys), SQLite kv | Data at rest on the device is encrypted |
| Motion | Reanimated 4, Gesture Handler, Haptics | Micro-interactions run on the UI thread |

## Repository layout

```
apps/mobile/src
  app/                 Routes (Expo Router). Screens only; no business logic.
  core/                Config, Supabase client, API gateway, query, theme, i18n, storage
  features/<feature>/  domain/ (pure, tested) · engine/ · data/ · components/ · strings.ts
  shared/              Design-system UI, shared hooks, pure formatting helpers
supabase/
  migrations/          Schema, RLS, RPCs, capture purpose, schedules
  functions/           push-dispatch, delete-account
  tests/               pgTAP suites (RLS, invitations, sharing, ingest/geofence, SOS/trips)
```

The features are `location`, `map`, `people`, `places`, `trips`, `safety`, `privacy`, `profile`, `circles`, `notifications`, `auth` and `navigation`. Each feature owns its own translations (Spanish and English).

## Security model

- **The server decides what you can see.** Clients only read through `SECURITY DEFINER` RPCs that check `auth.uid()`, use `search_path = ''`, and apply grants with a monotonic epoch. Approximate scope is coarsened on the server to a 0.02° grid, so the client never receives the precise point.
- **RLS is on for every table.** `anon` and `authenticated` can't write directly; all mutations go through RPCs.
- **Realtime runs on private Broadcast channels** (`user:<uid>`), with RLS on `realtime.messages`.
- **Invitations are single-use.** They're 10-character codes that expire after 15 minutes. Only a SHA-256 hash is stored, and they're rate limited.
- **The service-role key never ships in the app.** It lives only in the edge functions.
- **Push payloads are minimal.** They carry a generic title and body plus a type and resource id, never coordinates.
- **The device is protected too.** Sessions are stored in SecureStore (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), the offline location queue is encrypted with SQLCipher and purged by epoch and TTL, and Android backups are disabled.
- **Blocking is silent.** A block removes every grant and isn't notified to the blocked person. Reports go to `abuse_reports`.

## Location pipeline

`validate → dedupe → order → jump filter → speed (native or estimated) → EMA smoothing → activity fusion with hysteresis → power-profile governor → encrypted queue → batched, idempotent upload with backoff and jitter → source epoch / stale-source handling`

When a speed can't be measured, it's shown as unavailable, never as `0`. Activity labels state their source: the OS, the model ("likely") or the user.

## Running locally

Requirements: Node 22+, Docker Desktop, the Supabase CLI (`npx supabase`), and Android Studio (SDK + emulator) or Xcode.

```powershell
npx supabase start
```

```powershell
npx supabase test db
```

Create `apps/mobile/.env.local` from the values that `npx supabase status` prints:

```
EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321   # Android emulator → host machine
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```

```powershell
cd apps/mobile; npx expo run:android
```

Checks:

```powershell
cd apps/mobile; npx tsc --noEmit; npx vitest run; npx expo-doctor
```

### Push delivery (per environment)

1. Create the two Vault secrets once per environment (the dispatch secret is generated inside the database, so nobody has to see or copy it; the function verifies it through `public.verify_dispatch_secret`, which only the service role can call):
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_dispatch_secret');
   ```
2. Deploy the functions: `npx supabase functions deploy delete-account` and `npx supabase functions deploy push-dispatch --no-verify-jwt` (it authenticates with the Vault secret instead of a JWT).
3. Replace the EAS `projectId` placeholder in `app.json`.

Production (`seeyou-prod`, ref `scmfspifcbpzlboaopbe`) already has all of this configured.

pg_cron runs `app.run_maintenance()` every 10 minutes and the push dispatcher every minute.

## Product rules

The app implements the integral specification (rules RN-01 to RN-20 and screens S01 to S32), with one deliberate change: there is **no "Anyone" audience option**. Every share targets a specific, connected person or circle.
