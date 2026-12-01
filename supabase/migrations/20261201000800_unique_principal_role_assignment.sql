-- Keep only one active profile assigned to the principal role.
create or replace function public.admin_ubah_peran_staf(p_uid uuid, p_peran text)
returns void
language plpgsql
security invoker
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

  perform pg_advisory_xact_lock(9345, 2217);

  if p_uid is null or p_uid = (select auth.uid()) then
    raise exception 'Administrator tidak dapat mengubah peran akun sendiri.';
  end if;

  if v_role not in ('kepala_sekolah','operator','guru','wali_kelas','guru_bk') then
    raise exception 'Peran staf tidak valid. Administrator utama ditetapkan secara khusus.';
  end if;

  if v_role = 'kepala_sekolah'
     and exists (
       select 1 from public.profil
       where peran = 'kepala_sekolah'
         and id <> p_uid
     ) then
    raise exception 'Kepala sekolah sudah ditetapkan. Ubah peran kepala sekolah saat ini terlebih dahulu.';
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
     and v_admin_count <= 1 then
    raise exception 'Tidak dapat menurunkan administrator terakhir.';
  end if;

  update public.profil set peran = v_role where id = p_uid;
  update public.tenaga_pendidik set peran = v_role where id = p_uid;

  if not found then
    raise exception 'Data tenaga pendidik tidak ditemukan.';
  end if;
end;
$$;

revoke all on function public.admin_ubah_peran_staf(uuid, text) from public;
revoke all on function public.admin_ubah_peran_staf(uuid, text) from anon;
grant execute on function public.admin_ubah_peran_staf(uuid, text) to authenticated;
