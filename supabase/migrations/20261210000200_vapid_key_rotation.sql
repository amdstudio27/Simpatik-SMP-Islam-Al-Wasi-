create or replace function public.get_push_vapid_keys()
returns table (public_key text, private_key text)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    max(decrypted_secret) filter (where name = 'simpatik_push_vapid_public_key_v2') as public_key,
    max(decrypted_secret) filter (where name = 'simpatik_push_vapid_private_key_v2') as private_key
  from vault.decrypted_secrets;
$$;
