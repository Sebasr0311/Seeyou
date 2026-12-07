#!/usr/bin/env bash
# Local-dev helper: makes a test peer share a live location with another test user.
# Only talks to the local stack (supabase start). Uses the public anon key, never the service role.
#
# Usage: supabase/dev/seed-peer.sh <peer_email> <password> <viewer_contact_id> <lat> <lng> [battery%]
# Test accounts used during manual QA (local only):
#   ana@seeyou.test / SeeyouDev2026   bob@seeyou.test / SeeyouDev2026
set -euo pipefail

API="${SUPABASE_URL:-http://127.0.0.1:54321}"
ANON="${SUPABASE_ANON_KEY:?set SUPABASE_ANON_KEY (printed by supabase start)}"
EMAIL="$1"; PASS="$2"; VIEWER="$3"; LAT="$4"; LNG="$5"; BATT="${6:-80}"

HASH=$(printf "%s" "seed-$EMAIL" | sha256sum | cut -c1-64)
json() { python -c "import sys,json;d=json.load(sys.stdin);print(d$1)"; }
rpc() { curl -sS -X POST "$API/rest/v1/rpc/$1" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d "$2"; }

TOKEN=$(curl -sS -X POST "$API/auth/v1/token?grant_type=password" -H "apikey: $ANON" \
  -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" | json "['access_token']")

DEV=$(rpc register_device "{\"p_installation_hash\":\"$HASH\",\"p_platform\":\"android\",\"p_model\":\"seed\",\"p_app_version\":\"dev\",\"p_push_token\":null}")
DEVICE_ID=$(echo "$DEV" | json "['device_id']")
rpc set_location_source "{\"p_device_id\":\"$DEVICE_ID\"}" >/dev/null
EPOCH=$(rpc register_device "{\"p_installation_hash\":\"$HASH\",\"p_platform\":\"android\",\"p_model\":\"seed\",\"p_app_version\":\"dev\",\"p_push_token\":null}" | json "['source_epoch']")

rpc set_sharing_grant "{\"p_viewer\":\"$VIEWER\",\"p_scope\":\"precise\",\"p_speed\":true,\"p_activity\":true,\"p_battery\":true,\"p_eta\":true,\"p_duration_minutes\":null}" >/dev/null

NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
SAMPLE=$(python -c "import uuid,json;print(json.dumps([{'sample_id':str(uuid.uuid4()),'sequence':int(__import__('time').time()),'latitude':$LAT,'longitude':$LNG,'horizontal_accuracy_m':12,'speed_mps':1.3,'activity':'WALKING','battery_pct':$BATT,'observed_at':'$NOW'}]))")
rpc ingest_locations "{\"p_device_id\":\"$DEVICE_ID\",\"p_source_epoch\":$EPOCH,\"p_samples\":$SAMPLE}"
echo
