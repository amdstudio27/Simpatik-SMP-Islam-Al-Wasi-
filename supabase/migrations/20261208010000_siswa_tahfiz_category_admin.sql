-- Allow trusted database administrators to apply school-managed Tahfiz categorization.
-- The application trigger still requires an authenticated school admin for user-originated changes.
create or replace function private.protect_siswa_tahfiz_flag()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.is_tahfiz is distinct from old.is_tahfiz
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
     and not coalesce(private.is_admin(), false) then
    raise exception 'Hanya admin sekolah yang dapat mengubah kategori siswa Tahfiz.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- DataContext reads the category alongside the restricted student directory.
grant select (is_tahfiz) on table public.siswa to anon;
