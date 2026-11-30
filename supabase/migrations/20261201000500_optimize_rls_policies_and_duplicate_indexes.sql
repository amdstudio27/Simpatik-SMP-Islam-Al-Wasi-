-- Optimasi policy RLS tanpa mengubah cakupan akses, dan hilangkan indeks duplikat.
-- Siswa tetap hanya dapat membaca/mengubah data miliknya; staf/admin tetap mengikuti role.
begin;

-- Indeks duplikat: pertahankan indeks dengan nama kanonis.
drop index if exists public.idx_catatan_siswa;
drop index if exists public.idx_perilaku_siswa;
drop index if exists public.idx_penilaian_siswa_student;

-- Indeks foreign key server Google Forms yang sebelumnya belum tersedia.
create index if not exists idx_google_form_exam_participants_student
  on public.google_form_exam_participants (student_id);
create index if not exists idx_google_form_participant_tokens_exam
  on public.google_form_participant_tokens (exam_id);
create index if not exists idx_google_form_participant_tokens_student
  on public.google_form_participant_tokens (student_id);
create index if not exists idx_google_form_results_student
  on public.google_form_results (student_id);

-- Absensi: satu SELECT policy gabungan; staf tetap CRUD penuh, siswa baca miliknya.
drop policy if exists "siswa lihat absensi sendiri" on public.absensi;
drop policy if exists "staf kelola absensi" on public.absensi;
create policy "staf dan siswa baca absensi"
  on public.absensi for select to authenticated
  using (
    (select private.is_staf())
    or siswa_id in (select id from public.siswa where user_id = (select auth.uid()))
  );
create policy "staf tambah absensi"
  on public.absensi for insert to authenticated
  with check ((select private.is_staf()));
create policy "staf ubah absensi"
  on public.absensi for update to authenticated
  using ((select private.is_staf()))
  with check ((select private.is_staf()));
create policy "staf hapus absensi"
  on public.absensi for delete to authenticated
  using ((select private.is_staf()));

-- Nilai: sama, staf CRUD dan siswa hanya SELECT nilai miliknya.
drop policy if exists "siswa lihat nilai sendiri" on public.nilai;
drop policy if exists "staf kelola nilai" on public.nilai;
create policy "staf dan siswa baca nilai"
  on public.nilai for select to authenticated
  using (
    (select private.is_staf())
    or siswa_id in (select id from public.siswa where user_id = (select auth.uid()))
  );
create policy "staf tambah nilai"
  on public.nilai for insert to authenticated
  with check ((select private.is_staf()));
create policy "staf ubah nilai"
  on public.nilai for update to authenticated
  using ((select private.is_staf()))
  with check ((select private.is_staf()));
create policy "staf hapus nilai"
  on public.nilai for delete to authenticated
  using ((select private.is_staf()));

-- Penilaian siswa: staf CRUD, siswa hanya membaca skor dirinya.
drop policy if exists "siswa lihat penilaian sendiri" on public.penilaian_siswa;
drop policy if exists "staf kelola penilaian_siswa" on public.penilaian_siswa;
create policy "staf dan siswa baca penilaian siswa"
  on public.penilaian_siswa for select to authenticated
  using (
    (select private.is_staf())
    or siswa_id in (select id from public.siswa where user_id = (select auth.uid()))
  );
create policy "staf tambah penilaian siswa"
  on public.penilaian_siswa for insert to authenticated
  with check ((select private.is_staf()));
create policy "staf ubah penilaian siswa"
  on public.penilaian_siswa for update to authenticated
  using ((select private.is_staf()))
  with check ((select private.is_staf()));
create policy "staf hapus penilaian siswa"
  on public.penilaian_siswa for delete to authenticated
  using ((select private.is_staf()));

-- Riwayat kelas: gabungkan SELECT staf/siswa, admin tetap dapat menulis.
drop policy if exists "siswa lihat riwayat kelas sendiri" on public.riwayat_kelas_siswa;
drop policy if exists "staf baca riwayat_kelas_siswa" on public.riwayat_kelas_siswa;
create policy "staf dan siswa baca riwayat kelas"
  on public.riwayat_kelas_siswa for select to authenticated
  using (
    (select private.is_staf())
    or siswa_id in (select id from public.siswa where user_id = (select auth.uid()))
  );

-- Siswa: gabungkan SELECT dan UPDATE admin/self. Trigger cegah_ubah_data_resmi
-- tetap mencegah siswa mengubah data resmi (status, kelas, NISN, user_id, dll).
drop policy if exists "siswa lihat data sendiri" on public.siswa;
drop policy if exists "staf lihat semua siswa" on public.siswa;
create policy "staf dan siswa baca data siswa"
  on public.siswa for select to authenticated
  using ((select private.is_staf()) or user_id = (select auth.uid()));

drop policy if exists "admin ubah siswa" on public.siswa;
drop policy if exists "siswa isi biodata sendiri" on public.siswa;
create policy "admin dan siswa ubah data siswa"
  on public.siswa for update to authenticated
  using ((select private.is_admin()) or user_id = (select auth.uid()))
  with check ((select private.is_admin()) or user_id = (select auth.uid()));

-- Pendaftaran anonim: role authenticated tidak lagi memiliki policy INSERT yang
-- tumpang tindih; staf/admin menambah siswa melalui policy admin tersendiri.
drop policy if exists "admin tambah siswa" on public.siswa;
drop policy if exists "daftar siswa baru" on public.siswa;
create policy "admin tambah siswa"
  on public.siswa for insert to authenticated
  with check ((select private.is_admin()));
create policy "daftar siswa baru"
  on public.siswa for insert to anon
  with check (
    status = 'menunggu'
    and user_id is null
    and nisn is not null
    and char_length(nisn) between 3 and 30
    and char_length(nama) between 3 and 100
  );

-- Tenaga pendidik: satu UPDATE policy admin/self. Trigger guard tetap mengunci
-- role, email, status, NIP, bidang, dan kelas untuk akun non-admin.
drop policy if exists "admin ubah tenaga_pendidik" on public.tenaga_pendidik;
drop policy if exists "pendidik ubah identitas sendiri" on public.tenaga_pendidik;
create policy "admin dan pendidik ubah tenaga_pendidik"
  on public.tenaga_pendidik for update to authenticated
  using ((select private.is_admin()) or id = (select auth.uid()))
  with check ((select private.is_admin()) or id = (select auth.uid()));

commit;
