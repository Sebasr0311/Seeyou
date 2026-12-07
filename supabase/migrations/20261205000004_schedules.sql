-- Background schedules: data retention/maintenance and push delivery.
-- push-dispatch needs two Vault secrets (set once per environment, never in git):
--   select vault.create_secret('https://<project>.supabase.co', 'project_url');
--   select vault.create_secret('<random 32+ chars>', 'push_dispatch_secret');
-- and the same secret as the PUSH_DISPATCH_SECRET function env var.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Calls the push-dispatch edge function when the secrets are configured.
create or replace function app.trigger_push_dispatch()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.outbox where sent_at is null and next_attempt_at <= now()) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/push-dispatch',
    headers := jsonb_build_object('content-type', 'application/json', 'x-dispatch-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;
revoke all on function app.trigger_push_dispatch() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('seeyou-maintenance', 'seeyou-push-dispatch');
  perform cron.schedule('seeyou-maintenance', '*/10 * * * *', 'select app.run_maintenance()');
  perform cron.schedule('seeyou-push-dispatch', '* * * * *', 'select app.trigger_push_dispatch()');
end;
$$;
