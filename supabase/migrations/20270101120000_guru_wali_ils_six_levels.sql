-- Six sequential ILS levels for Guru Wali, with per-student and per-semester history.
-- Existing setoran_guru_wali rows are retained and are not rewritten.

create table public.guru_wali_ils_item (
  item_key text primary key,
  level smallint not null check (level between 1 and 6),
  label text not null,
  urutan smallint not null check (urutan > 0),
  unique (level, urutan),
  unique (level, item_key)
);

insert into public.guru_wali_ils_item (item_key, level, label, urutan) values
  ('niat_subuh',1,'Niat Sholat Subuh',1),
  ('niat_dzuhur',1,'Niat Sholat Zuhur',2),
  ('niat_ashar',1,'Niat Sholat Asar',3),
  ('niat_maghrib',1,'Niat Sholat Magrib',4),
  ('niat_isya',1,'Niat Sholat Isya',5),
  ('doa_iftitah',1,'Doa Iftitah',6),
  ('bacaan_rukuk',1,'Bacaan Rukuk',7),
  ('bacaan_itidal',1,'Bacaan I’tidal',8),
  ('bacaan_sujud',1,'Bacaan Sujud',9),
  ('duduk_antara_dua_sujud',1,'Duduk antara Dua Sujud',10),
  ('tahiyat_awal',1,'Tahiyat Awal',11),
  ('tahiyat_akhir',1,'Tahiyat Akhir',12),

  ('niat_wudhu',2,'Niat Wudhu',1),
  ('niat_tayammum',2,'Niat Tayammum',2),
  ('niat_mandi_wajib',2,'Niat Mandi Wajib',3),
  ('doa_setelah_wudhu',2,'Doa setelah Wudhu',4),
  ('doa_setelah_tayammum',2,'Doa setelah Tayammum',5),
  ('doa_setelah_mandi_wajib',2,'Doa setelah Mandi Wajib',6),
  ('doa_bangun_tidur',2,'Doa Bangun Tidur',7),
  ('doa_masuk_wc',2,'Doa Masuk WC',8),
  ('doa_keluar_wc',2,'Doa Keluar WC',9),

  ('niat_dhuha',3,'Niat Sholat Dhuha',1),
  ('niat_tarawih',3,'Niat Sholat Tarawih',2),
  ('niat_witir_3_rakaat',3,'Niat Sholat Witir 3 Rakaat',3),
  ('niat_witir_2_plus_1',3,'Niat Sholat Witir 2+1 Rakaat',4),
  ('niat_tahajjud',3,'Niat Sholat Tahajjud',5),
  ('niat_tahiyatul_masjid',3,'Niat Sholat Tahiyatul Masjid',6),
  ('niat_idul_fitri',3,'Niat Sholat Idul Fitri',7),
  ('niat_idul_adha',3,'Niat Sholat Idul Adha',8),

  ('zikir_setelah_sholat',4,'Zikir setelah Sholat',1),
  ('doa_setelah_sholat',4,'Doa setelah Sholat',2),
  ('doa_melepas_pakaian',4,'Doa Melepas Pakaian',3),
  ('doa_memakai_pakaian',4,'Doa Memakai Pakaian',4),
  ('doa_bercermin',4,'Doa Bercermin',5),
  ('doa_masuk_masjid',4,'Doa Masuk Masjid',6),
  ('doa_keluar_masjid',4,'Doa Keluar Masjid',7),
  ('doa_keluar_rumah',4,'Doa Keluar Rumah',8),
  ('doa_naik_kendaraan',4,'Doa Naik Kendaraan',9),

  ('niat_jenazah_laki',5,'Niat Sholat Jenazah Laki-laki',1),
  ('niat_jenazah_perempuan',5,'Niat Sholat Jenazah Perempuan',2),
  ('bacaan_setiap_takbir_jenazah',5,'Bacaan setiap Takbir Sholat Jenazah',3),
  ('doa_qunut',5,'Doa Qunut',4),
  ('bacaan_sujud_sahwi',5,'Bacaan Sujud Sahwi',5),
  ('bacaan_sujud_tilawah',5,'Bacaan Sujud Tilawah',6),

  ('doa_memohon_kecerdasan',6,'Doa Memohon Kecerdasan / Sebelum Belajar',1),
  ('doa_sebelum_makan',6,'Doa Sebelum Makan',2),
  ('doa_lupa_makan',6,'Doa ketika Lupa Membaca Doa Makan',3),
  ('doa_setelah_makan',6,'Doa setelah Makan',4),
  ('doa_ketika_hujan',6,'Doa ketika Hujan',5),
  ('doa_ketika_petir',6,'Doa ketika Petir',6),
  ('doa_hujan_reda',6,'Doa ketika Hujan Reda',7),
  ('doa_menjenguk_sakit',6,'Doa Menjenguk Orang Sakit',8),
  ('doa_bersin',6,'Doa ketika Bersin dan Menjawab Bersin',9),
  ('doa_pernikahan',6,'Doa Pernikahan',10),
  ('doa_sebelum_tidur',6,'Doa Sebelum Tidur',11)
on conflict (item_key) do nothing;

alter table public.guru_wali_ils_item enable row level security;
revoke all on table public.guru_wali_ils_item from anon, authenticated;
grant select on table public.guru_wali_ils_item to authenticated;
create policy "staf baca daftar item ILS Guru Wali"
  on public.guru_wali_ils_item for select to authenticated
  using ((select private.is_staf()));

create table public.setoran_guru_wali_level (
  siswa_id bigint not null references public.siswa(id) on delete restrict,
  level smallint not null check (level between 1 and 6),
  tahun_ajaran_id bigint not null references public.tahun_ajaran(id) on delete restrict,
  semester text not null check (semester in ('Ganjil','Genap')),
  checklist jsonb not null default '{}'::jsonb check (jsonb_typeof(checklist) = 'object'),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (siswa_id, level, tahun_ajaran_id, semester)
);

create index setoran_guru_wali_level_student_idx
  on public.setoran_guru_wali_level (siswa_id, level, updated_at desc);

alter table public.setoran_guru_wali_level enable row level security;
revoke all on table public.setoran_guru_wali_level from anon, authenticated;
grant select, insert, update on table public.setoran_guru_wali_level to authenticated;

create policy "guru wali dan admin baca progres ILS"
  on public.setoran_guru_wali_level for select to authenticated
  using ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)));

create policy "guru wali dan admin tambah progres ILS"
  on public.setoran_guru_wali_level for insert to authenticated
  with check ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)));

create policy "guru wali dan admin ubah progres ILS"
  on public.setoran_guru_wali_level for update to authenticated
  using ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)))
  with check ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)));

-- Simulasi memakai tabel transaksi terpisah, sementara master siswa dan penugasan
-- Guru Wali tetap dibaca dari data produksi.
create table public.simulasi_setoran_guru_wali_level
  (like public.setoran_guru_wali_level including all);
alter table public.simulasi_setoran_guru_wali_level
  add constraint simulasi_setoran_guru_wali_level_siswa_id_fkey
    foreign key (siswa_id) references public.siswa(id) on delete restrict,
  add constraint simulasi_setoran_guru_wali_level_tahun_ajaran_id_fkey
    foreign key (tahun_ajaran_id) references public.tahun_ajaran(id) on delete restrict,
  add constraint simulasi_setoran_guru_wali_level_updated_by_fkey
    foreign key (updated_by) references auth.users(id);

alter table public.simulasi_setoran_guru_wali_level enable row level security;
revoke all on table public.simulasi_setoran_guru_wali_level from anon, authenticated;
grant select, insert, update on table public.simulasi_setoran_guru_wali_level to authenticated;

create policy "guru wali dan admin baca progres ILS simulasi"
  on public.simulasi_setoran_guru_wali_level for select to authenticated
  using ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)));

create policy "guru wali dan admin tambah progres ILS simulasi"
  on public.simulasi_setoran_guru_wali_level for insert to authenticated
  with check ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)));

create policy "guru wali dan admin ubah progres ILS simulasi"
  on public.simulasi_setoran_guru_wali_level for update to authenticated
  using ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)))
  with check ((select private.is_admin()) or (select private.is_guru_wali_for_student(siswa_id)));

create or replace function private.guard_guru_wali_ils_progress()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  previous_level_complete boolean := true;
begin
  if exists (
    select 1
    from jsonb_object_keys(new.checklist) as entry(item_key)
    where not exists (
      select 1 from public.guru_wali_ils_item item
      where item.level = new.level and item.item_key = entry.item_key
    )
  ) then
    raise exception 'Checklist berisi item yang tidak termasuk level ini.';
  end if;

  if exists (
    select 1
    from jsonb_object_keys(new.checklist) as entry(item_key)
    where jsonb_typeof(new.checklist -> entry.item_key) <> 'boolean'
  ) then
    raise exception 'Nilai checklist harus berupa boolean.';
  end if;

  if new.level > 1 then
    if tg_table_name = 'simulasi_setoran_guru_wali_level' then
      select exists (
        select 1
        from public.simulasi_setoran_guru_wali_level previous
        where previous.siswa_id = new.siswa_id
          and previous.level = new.level - 1
          and not exists (
            select 1
            from public.guru_wali_ils_item item
            where item.level = previous.level
              and previous.checklist ->> item.item_key is distinct from 'true'
          )
      ) into previous_level_complete;
    else
      select exists (
        select 1
        from public.setoran_guru_wali_level previous
        where previous.siswa_id = new.siswa_id
          and previous.level = new.level - 1
          and not exists (
            select 1
            from public.guru_wali_ils_item item
            where item.level = previous.level
              and previous.checklist ->> item.item_key is distinct from 'true'
          )
      ) into previous_level_complete;
    end if;

    if not previous_level_complete then
      raise exception 'Level sebelumnya harus diselesaikan sebelum membuka level berikutnya.';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.checklist is distinct from new.checklist
    and not exists (
      select 1
      from public.guru_wali_ils_item item
      where item.level = old.level
        and old.checklist ->> item.item_key is distinct from 'true'
    )
  then
    raise exception 'Level yang sudah selesai tidak dapat diubah.';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger setoran_guru_wali_level_guard
  before insert or update on public.setoran_guru_wali_level
  for each row execute function private.guard_guru_wali_ils_progress();

create trigger simulasi_setoran_guru_wali_level_guard
  before insert or update on public.simulasi_setoran_guru_wali_level
  for each row execute function private.guard_guru_wali_ils_progress();

-- Guru/wali kelas boleh menambahkan siswa ke daftar bimbingannya sendiri.
-- Primary key guru_wali_siswa(siswa_id) tetap mencegah penugasan ganda.
create policy "guru wali baca penugasan untuk daftar siswa tersedia"
  on public.guru_wali_siswa for select to authenticated
  using (
    (select private.peran_saya()) in ('guru','wali_kelas')
    and exists (
      select 1 from public.tenaga_pendidik teacher
      where teacher.id = (select auth.uid())
        and teacher.status = 'aktif'
    )
  );

create policy "guru wali tambah penugasan siswa sendiri"
  on public.guru_wali_siswa for insert to authenticated
  with check (
    guru_id = (select auth.uid())
    and (select private.peran_saya()) in ('guru','wali_kelas')
    and exists (
      select 1 from public.tenaga_pendidik teacher
      where teacher.id = (select auth.uid())
        and teacher.status = 'aktif'
    )
  );

notify pgrst, 'reload schema';
