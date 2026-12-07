alter table public.siswa
  add column if not exists is_tahfiz boolean not null default false;

create or replace function private.protect_siswa_tahfiz_flag()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if new.is_tahfiz is distinct from old.is_tahfiz
     and not coalesce(private.is_admin(), false) then
    raise exception 'Hanya admin sekolah yang dapat mengubah kategori siswa Tahfiz.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists protect_siswa_tahfiz_flag on public.siswa;
create trigger protect_siswa_tahfiz_flag
before update of is_tahfiz on public.siswa
for each row execute function private.protect_siswa_tahfiz_flag();

comment on column public.siswa.is_tahfiz is
  'Penanda siswa program Tahfiz; siswa Tahfiz dihitung hadir secara default pada presensi.';
