// Permanently deletes the calling user's account. The service-role key lives only
// here (server side). Every user-owned row cascades from auth.users; avatars are
// removed from storage explicitly because storage objects do not cascade.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: cors });

  const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!jwt) return new Response('unauthorized', { status: 401, headers: cors });

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Verify the token with Auth instead of trusting its claims.
  const { data: userData, error: userError } = await admin.auth.getUser(jwt);
  const user = userData?.user;
  if (userError || !user) return new Response('unauthorized', { status: 401, headers: cors });

  const { data: files } = await admin.storage.from('avatars').list(user.id, { limit: 100 });
  if (files?.length) await admin.storage.from('avatars').remove(files.map((f) => `${user.id}/${f.name}`));

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error)
    return new Response(JSON.stringify({ error: 'delete_failed' }), {
      status: 500,
      headers: { ...cors, 'content-type': 'application/json' },
    });

  return new Response(JSON.stringify({ deleted: true }), {
    headers: { ...cors, 'content-type': 'application/json' },
  });
});
