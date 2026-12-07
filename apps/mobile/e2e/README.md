# End-to-end tests

Two layers cover every user journey.

## 1. Backend journeys (pgTAP), run in CI on every change

`supabase/tests/009_e2e_flows.test.sql` drives the real database through exactly the RPCs
and table reads the app uses (`src/core/api/api.ts`, the location engine and the device
registry): sign-up, onboarding, devices, invitations, contacts, sharing (precise /
approximate, attributes, pause), location upload and check-in, places and geofence alerts,
trips, history, circles, emergency contacts and SOS, notifications, blocking and reporting,
data export, avatars in storage, realtime topics and anonymous access. It also checks the
security hardening (no client access to internal helpers, push tokens released on sign-out).

```powershell
npx supabase start
npx supabase test db
```

## 2. UI journeys (Maestro) on an emulator or device

Requires a development build pointing at the local stack and [Maestro](https://maestro.dev).

```powershell
npx supabase start
npx supabase status            # copy API URL, anon key and service_role key
cd apps/mobile
$env:SUPABASE_URL="http://127.0.0.1:54321"; $env:SUPABASE_ANON_KEY="..."; $env:SUPABASE_SERVICE_ROLE_KEY="..."
node e2e/seed.mjs              # creates ana@e2e.test / beto@e2e.test, prints a join code
npx expo run:android           # dev build with EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321
maestro test e2e/maestro -e JOIN_CODE=<code from seed>
```

| Flow | Covers |
| --- | --- |
| 01 | Sign-up form validation (name, email, password, consents) |
| 02 | Wrong password (non-enumerating message), sign-in, onboarding |
| 03 | Map shows a live contact, person panel, profile, share editor |
| 04 | Place create → edit → delete |
| 05 | Trip with a viewer → arrived |
| 06 | Emergency contacts, SOS countdown cancelled before sending |
| 07 | Theme, language, units, privacy, devices, diagnostics, data export |
| 08 | Invitation code, invalid manual code, join preview |
| 09 | Pause / resume sharing, sign out |

`seed.mjs` refuses any non-local URL; never run it against production.
