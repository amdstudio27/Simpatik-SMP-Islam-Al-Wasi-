alter table public.pengumuman
  drop constraint if exists pengumuman_sasaran_check;

alter table public.pengumuman
  add constraint pengumuman_sasaran_check
  check (
    cardinality(sasaran) > 0
    and sasaran <@ array['semua', 'staf', 'siswa', 'report']::text[]
  );
