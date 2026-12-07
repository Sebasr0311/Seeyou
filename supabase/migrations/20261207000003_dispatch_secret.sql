-- push-dispatch authenticates pg_cron with a shared secret. Instead of keeping two
-- copies (Vault + a function env var that someone has to paste by hand), the function
-- asks the database. Only the service role can call this; it compares SHA-256 digests
-- so the check leaks nothing about the secret through timing.
create or replace function public.verify_dispatch_secret(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_secret, '') <> '' and exists (
    select 1 from vault.decrypted_secrets
    where name = 'push_dispatch_secret'
      and extensions.digest(decrypted_secret, 'sha256') = extensions.digest(p_secret, 'sha256')
  );
$$;
revoke all on function public.verify_dispatch_secret(text) from public, anon, authenticated;
grant execute on function public.verify_dispatch_secret(text) to service_role;
