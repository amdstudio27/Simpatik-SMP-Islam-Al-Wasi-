create or replace view private.push_vapid_config as
select
  max(decrypted_secret) filter (where name = 'simpatik_push_vapid_public_key_v2') as public_key,
  max(decrypted_secret) filter (where name = 'simpatik_push_vapid_private_key_v2') as private_key
from vault.decrypted_secrets;

revoke all on private.push_vapid_config from public, anon, authenticated;
grant select on private.push_vapid_config to service_role;

revoke select on vault.decrypted_secrets from service_role;
revoke usage on schema vault from service_role;

create or replace function public.get_push_vapid_keys()
returns table (public_key text, private_key text)
language sql
stable
security invoker
set search_path = ''
as $$
  select config.public_key, config.private_key
  from private.push_vapid_config config;
$$;

revoke all on function public.get_push_vapid_keys() from public, anon, authenticated;
grant execute on function public.get_push_vapid_keys() to service_role;
