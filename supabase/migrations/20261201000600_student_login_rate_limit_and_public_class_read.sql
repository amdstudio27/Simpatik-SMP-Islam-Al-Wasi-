-- Rate limit login siswa lintas instance Edge Function.
-- Key hash dibuat HMAC di server; tabel dan RPC tidak boleh diakses anon/authenticated.
begin;

create table if not exists private.student_login_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts >= 1)
);
create index if not exists student_login_rate_limits_window_idx
  on private.student_login_rate_limits (window_started_at);

alter table private.student_login_rate_limits enable row level security;
revoke all on private.student_login_rate_limits from public, anon, authenticated;
grant all on private.student_login_rate_limits to service_role;

create or replace function public.check_student_login_rate_limit(
  p_key_hash text,
  p_limit integer default 8,
  p_window_seconds integer default 600
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_attempts integer;
  v_window_started_at timestamptz;
  v_expired boolean;
begin
  if p_key_hash is null or length(p_key_hash) <> 64 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  delete from private.student_login_rate_limits
   where window_started_at < v_now - interval '24 hours';

  insert into private.student_login_rate_limits as current_row (key_hash, window_started_at, attempts)
  values (p_key_hash, v_now, 1)
  on conflict (key_hash) do update
    set window_started_at = case
          when current_row.window_started_at + pg_catalog.make_interval(secs => p_window_seconds) <= v_now then v_now
          else current_row.window_started_at
        end,
        attempts = case
          when current_row.window_started_at + pg_catalog.make_interval(secs => p_window_seconds) <= v_now then 1
          else current_row.attempts + 1
        end
  returning attempts, window_started_at into v_attempts, v_window_started_at;

  v_expired := v_window_started_at + pg_catalog.make_interval(secs => p_window_seconds) <= v_now;
  if v_expired then
    return true;
  end if;
  return v_attempts <= p_limit;
end;
$function$;

revoke execute on function public.check_student_login_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_student_login_rate_limit(text, integer, integer) to service_role;

-- Kelas hanya berisi tingkat VII/VIII/IX; perlu dibaca anonim agar form
-- pendaftaran dapat mengubah label kelas ke kelas_id tanpa menebak ID.
drop policy if exists "baca kelas" on public.kelas;
create policy "baca kelas"
  on public.kelas for select to anon, authenticated
  using (true);

commit;
