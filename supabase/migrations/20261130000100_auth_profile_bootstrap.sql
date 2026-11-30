-- SIMPATIK Supabase auth/profile bootstrap.
-- Creates a least-privilege profile for newly authenticated school accounts.
-- The frontend publishable key never receives elevated database privileges.

create or replace function public.handle_new_simp_atik_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_name text := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(new.email, ''), '@', 1),
    'Pengguna SIMPATIK'
  );
  v_role text := case
    when v_email = 'amiruddin@smpialwasi-maros.sch.id' then 'super_admin'
    else 'guru'
  end;
begin
  if v_email not like '%@smpialwasi-maros.sch.id' then
    raise exception 'Akun harus menggunakan email sekolah';
  end if;
  insert into public.profil (id, nama, peran)
  values (new.id, v_name, v_role)
  on conflict (id) do update set nama = excluded.nama;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_simp_atik on auth.users;
create trigger on_auth_user_created_simp_atik
  after insert on auth.users
  for each row execute procedure public.handle_new_simp_atik_user();

-- Match the frontend's super_admin role to the database's admin policies.
create or replace function private.peran_saya()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when lower(coalesce(p.peran, '')) in ('super_admin', 'admin') then 'admin'
    when lower(coalesce(p.peran, '')) in ('kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk') then lower(p.peran)
    else null
  end
  from public.profil p
  where p.id = (select auth.uid())
$$;
