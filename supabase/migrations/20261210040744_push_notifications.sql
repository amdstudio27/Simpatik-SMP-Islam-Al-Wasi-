create schema if not exists private;

create table if not exists private.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  app_id text not null check (app_id in ('utama', 'students', 'report')),
  audience text not null check (audience in ('staf', 'siswa', 'report')),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_app_audience_check check (
    (app_id = 'utama' and audience = 'staf') or
    (app_id = 'students' and audience = 'siswa') or
    (app_id = 'report' and audience = 'report')
  )
);

alter table private.push_subscriptions enable row level security;
revoke all on table private.push_subscriptions from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, insert, update, delete on table private.push_subscriptions to service_role;

grant usage on schema vault to service_role;
grant select on vault.decrypted_secrets to service_role;

create index if not exists push_subscriptions_app_id_idx
  on private.push_subscriptions (app_id);

create or replace function public.register_push_subscription(
  p_app_id text,
  p_audience text,
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if current_user <> 'service_role' then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if not (
    (p_app_id = 'utama' and p_audience = 'staf') or
    (p_app_id = 'students' and p_audience = 'siswa') or
    (p_app_id = 'report' and p_audience = 'report')
  ) then
    raise exception 'Invalid app audience' using errcode = '22023';
  end if;

  if p_endpoint is null or length(p_endpoint) > 2048 or p_endpoint !~ '^https://[^[:space:]]+$' then
    raise exception 'Invalid push endpoint' using errcode = '22023';
  end if;

  if p_p256dh is null or length(p_p256dh) < 40 or length(p_p256dh) > 200
     or p_auth is null or length(p_auth) < 10 or length(p_auth) > 100 then
    raise exception 'Invalid push keys' using errcode = '22023';
  end if;

  insert into private.push_subscriptions (app_id, audience, endpoint, p256dh, auth)
  values (p_app_id, p_audience, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set app_id = excluded.app_id,
        audience = excluded.audience,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.list_push_subscriptions(p_app_ids text[])
returns table (
  id uuid,
  app_id text,
  endpoint text,
  p256dh text,
  auth text
)
language sql
security invoker
set search_path = ''
as $$
  select s.id, s.app_id, s.endpoint, s.p256dh, s.auth
  from private.push_subscriptions s
  where s.app_id = any(p_app_ids);
$$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from private.push_subscriptions where endpoint = p_endpoint;
$$;

create or replace function public.get_push_vapid_keys()
returns table (public_key text, private_key text)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    max(decrypted_secret) filter (where name = 'simpatik_push_vapid_public_key') as public_key,
    max(decrypted_secret) filter (where name = 'simpatik_push_vapid_private_key') as private_key
  from vault.decrypted_secrets;
$$;

revoke all on function public.register_push_subscription(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.list_push_subscriptions(text[]) from public, anon, authenticated;
revoke all on function public.remove_push_subscription(text) from public, anon, authenticated;
revoke all on function public.get_push_vapid_keys() from public, anon, authenticated;

grant execute on function public.register_push_subscription(text, text, text, text, text) to service_role;
grant execute on function public.list_push_subscriptions(text[]) to service_role;
grant execute on function public.remove_push_subscription(text) to service_role;
grant execute on function public.get_push_vapid_keys() to service_role;
