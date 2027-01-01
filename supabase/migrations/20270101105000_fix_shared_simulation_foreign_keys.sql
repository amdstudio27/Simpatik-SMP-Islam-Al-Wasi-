-- Keep transactional relationships inside the shared simulation dataset.
alter table public.simulasi_catatan_jurnal_siswa
  drop constraint catatan_jurnal_siswa_absensi_id_fkey;
alter table public.simulasi_catatan_jurnal_siswa
  add constraint catatan_jurnal_siswa_absensi_id_fkey
  foreign key (absensi_id) references public.simulasi_absensi(id);

alter table public.simulasi_evaluasi_jawaban
  drop constraint evaluasi_jawaban_evaluasi_id_fkey;
alter table public.simulasi_evaluasi_jawaban
  add constraint evaluasi_jawaban_evaluasi_id_fkey
  foreign key (evaluasi_id) references public.simulasi_evaluasi(id);

alter table public.simulasi_evaluasi_pertanyaan
  drop constraint evaluasi_pertanyaan_evaluasi_id_fkey;
alter table public.simulasi_evaluasi_pertanyaan
  add constraint evaluasi_pertanyaan_evaluasi_id_fkey
  foreign key (evaluasi_id) references public.simulasi_evaluasi(id);

alter table public.simulasi_penilaian_siswa
  drop constraint penilaian_siswa_penilaian_id_fkey;
alter table public.simulasi_penilaian_siswa
  add constraint penilaian_siswa_penilaian_id_fkey
  foreign key (penilaian_id) references public.simulasi_penilaian(id);

notify pgrst, 'reload schema';
