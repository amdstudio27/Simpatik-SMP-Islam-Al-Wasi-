-- Admin-only, atomic staff role management. The function updates the canonical
-- profile role and the teacher-directory role together, and blocks self-demotion.
create or replace function public.admin_ubah_peran_staf(p_uid uuid, p_peran text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := lower(trim(coalesce(p_peran, '')));
  v_admin_count integer;
  v_target_role text;
begin
  if not private.is_admin() then
    raise exception 'Hanya administrator SIMPATIK yang dapat mengubah peran staf.';
  end if;

  if p_uid is null or p_uid = (select auth.uid()) then
    raise exception 'Administrator tidak dapat mengubah peran akun sendiri.';
  end if;

  if v_role not in ('super_admin','kepala_sekolah','operator','guru','wali_kelas','guru_bk') then
    raise exception 'Peran staf tidak valid.';
  end if;

  select count(*) into v_admin_count
  from public.profil
  where lower(peran) in ('admin','super_admin');

  select peran into v_target_role
  from public.profil
  where id = p_uid;

  if v_target_role is null then
    raise exception 'Profil staf tidak ditemukan.';
  end if;

  if lower(v_target_role) in ('admin','super_admin')
     and v_role <> 'super_admin'
     and v_admin_count <= 1 then
    raise exception 'Tidak dapat menurunkan administrator terakhir.';
  end if;

  update public.profil
  set peran = case when v_role = 'super_admin' then 'admin' else v_role end
  where id = p_uid;

  update public.tenaga_pendidik
  set peran = case when v_role = 'super_admin' then 'admin' else v_role end
  where id = p_uid;

  if not found then
    raise exception 'Data tenaga pendidik tidak ditemukan.';
  end if;
end;
$$;

revoke all on function public.admin_ubah_peran_staf(uuid, text) from public;
revoke all on function public.admin_ubah_peran_staf(uuid, text) from anon;
grant execute on function public.admin_ubah_peran_staf(uuid, text) to authenticated;
