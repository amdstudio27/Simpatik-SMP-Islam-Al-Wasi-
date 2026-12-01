-- SIMPATIK staff authentication: permit email/password accounts,
-- but only for school-domain identities pre-registered in tenaga_pendidik.
-- The initial Super Admin account remains a tightly-scoped bootstrap exception.
create or replace function private.buat_profil_baru()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_nama text := coalesce(
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    split_part(lower(coalesce(new.email, 'pengguna')), '@', 1)
  );
  v_existing uuid;
  v_peran_awal text;
  v_peran text;
  v_provider text := coalesce(new.raw_app_meta_data->>'provider', '');
begin
  if new.raw_app_meta_data->>'peran' = 'siswa' then
    insert into public.profil (id, nama, peran)
    values (new.id, coalesce(nullif(new.raw_app_meta_data->>'nama', ''), v_nama), 'siswa');
    return new;
  end if;

  if v_email not like '%@smpialwasi-maros.sch.id'
     or v_provider not in ('email', 'google') then
    raise exception 'Akun SIMPATIK harus menggunakan email sekolah dan provider email yang diizinkan.';
  end if;

  if v_email = 'amiruddin@smpialwasi-maros.sch.id' then
    v_peran := 'admin';
    select id into v_existing
      from public.tenaga_pendidik
      where lower(email) = v_email
      limit 1;
  else
    select id, peran into v_existing, v_peran_awal
      from public.tenaga_pendidik
      where lower(email) = v_email
      limit 1;
    if v_existing is null then
      raise exception 'Email staf belum didaftarkan administrator SIMPATIK.';
    end if;
    v_peran := coalesce(v_peran_awal, 'guru');
  end if;

  insert into public.profil (id, nama, peran)
  values (new.id, v_nama, v_peran);

  if v_existing is not null then
    update public.tenaga_pendidik
      set id = new.id, peran = v_peran
      where id = v_existing;
  else
    insert into public.tenaga_pendidik (id, nama_lengkap, email, peran)
    values (new.id, v_nama, v_email, v_peran);
  end if;

  return new;
end
$function$;
