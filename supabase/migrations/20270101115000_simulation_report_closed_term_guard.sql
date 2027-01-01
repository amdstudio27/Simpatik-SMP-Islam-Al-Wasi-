-- Preserve the production rapor trigger's closed-semester condition while
-- redirecting its secondary writes to simulation tables only.
create or replace function public.simulasi_sinkronisasi_nilai_rapor()
returns trigger
language plpgsql
set search_path = public
as $function$
declare
  j jsonb := to_jsonb(new);
  y bigint;
  s text;
  n integer;
begin
  if tg_op = 'UPDATE'
    and (to_jsonb(old) - 'updated_at') = (to_jsonb(new) - 'updated_at') then
    return null;
  end if;

  s := case j->>'semester'
    when '1' then 'Ganjil'
    when '2' then 'Genap'
    else j->>'semester'
  end;
  y := coalesce(
    (j->>'tahun_ajaran_id')::bigint,
    (select id from public.tahun_ajaran where nama = j->>'tahun_ajaran' limit 1)
  );

  if not exists (
    select 1
    from public.riwayat_semester r
    where r.tahun_ajaran_id = y and r.semester = s and r.selesai is not null
  ) then
    return null;
  end if;

  if j->>'nilai' ~ '^[0-9]+$' then
    n := (j->>'nilai')::integer;
    update public.simulasi_capaian_siswa
    set nilai = n,
        teks = regexp_replace(
          teks,
          'yang (sangat baik|baik|cukup|kurang) dalam',
          'yang ' || case
            when n >= 90 then 'sangat baik'
            when n >= 85 then 'baik'
            when n >= 80 then 'cukup'
            else 'kurang'
          end || ' dalam'
        )
    where siswa_id = (j->>'siswa_id')::bigint
      and tahun_ajaran_id = y
      and semester = s
      and mapel = j->>'mapel';
  else
    update public.simulasi_penilaian_ekstrakurikuler p
    set predikat = j->>'nilai',
        keterangan = case j->>'nilai'
          when 'A' then 'Sangat aktif dalam mengikuti kegiatan'
          when 'B' then 'Aktif dalam mengikuti kegiatan'
          else ''
        end
    from public.ekstrakurikuler e
    where e.id = p.ekstrakurikuler_id
      and lower(e.nama) = lower(replace(j->>'mapel', '''', ''))
      and p.siswa_id = (j->>'siswa_id')::bigint
      and p.tahun_ajaran_id = y
      and p.semester = s;
  end if;

  return null;
end;
$function$;
