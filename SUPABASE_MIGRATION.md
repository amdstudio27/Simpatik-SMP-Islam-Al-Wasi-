# Migrasi backend SIMPATIK: Firebase → Supabase

Project Supabase: `kionzmyjgcjxbzuxacfp` (Simpatik SMP Islam Al-Wasi’).

## Yang sudah dimigrasi

| Area | Sumber lama | Sekarang |
|---|---|---|
| Login guru | Firebase Auth | Supabase Auth (Google, domain `@smpialwasi-maros.sch.id`) |
| Peran & profil | email di kode | tabel `profil` + `tenaga_pendidik` (peran dari database) |
| Siswa, guru, kelas, mapel, ekskul, pengaturan | Firestore | tabel Supabase (`DataContext.tsx`) |
| Absensi + catatan siswa | `attendance`, `journals` | `absensi`, `catatan_jurnal_siswa` |
| Jurnal guru, perilaku, konseling, penilaian | Firestore | `jurnal_guru`, `catatan_perilaku`, `konseling`, `penilaian(+_siswa)` |
| Keamanan | `firestore.rules` | RLS di semua tabel (fungsi bantu di schema `private`) |
| Sinkronisasi antar-perangkat | `onSnapshot` | Supabase Realtime (mengikuti RLS) |

Semua halaman lama tetap memakai `useAuth()` dan `useData()` dengan antarmuka yang sama.

## Pemetaan penting

- Peran `super_admin` di aplikasi = `admin` di database.
- Status siswa `Aktif` = `disetujui`; `menunggu`, `lulus`, `mutasi` sama. Siswa `ditolak` tidak ditampilkan.
- Kelas aplikasi (VII/VIII/IX) = tabel `kelas` (bukan `rombel`).
- Satu "sesi absensi" aplikasi = kumpulan baris `absensi` dengan tanggal + kelas + mapel yang sama.
- Admin dapat menambah guru lebih dulu di Master Data. Saat guru itu login Google pertama kali dengan email yang sama, akunnya otomatis ditautkan dan memakai peran yang sudah ditetapkan admin.
- Hanya `admin` dan `guru_bk` yang bisa membaca/menulis data konseling (sesuai aturan lama).

## Langkah manual (tidak bisa dilakukan lewat kode)

1. Supabase → Authentication → Providers → **Google**: aktifkan, isi Client ID & Secret dari Google Cloud Console.
2. Authentication → URL Configuration: tambahkan URL aplikasi (GitHub Pages / Render) ke **Redirect URLs**.
3. Aktifkan scope `forms.body.readonly` di OAuth consent screen jika impor Google Forms dipakai.
4. Deploy fungsi login siswa: `supabase functions deploy student-login --no-verify-jwt`.

## Belum dimigrasi (masih memakai Firebase / `server.ts`)

- Ujian: `ExamPage`, `GoogleFormExamPage`, `StudentGoogleFormExams`, `ExamCardsPage`, dan endpoint `/api/*` di `server.ts` (penilaian otomatis, token peserta Google Form).
  Tabel dasarnya sudah ada (`ujian*`, `google_form_*`); tinggal memindahkan logika.
- Portal siswa (`StudentPortalPage`, `StudentProfilePage`) dan pendaftaran siswa/guru: gunakan Edge Function `student-login` di folder `supabase/functions/` untuk login siswa (NISN + tanggal lahir).
- Menghapus dependensi `firebase`, `firebase-admin`, `firestore.rules`, dan `firebase-*.json` setelah semua di atas selesai.

## Catatan teknis

- Data ditulis ke server lebih dulu (tidak lagi "simpan lokal lalu sinkron"). Jika gagal, pengguna melihat pesan error. Cache lokal hanya untuk membaca saat offline dan dihapus saat logout.
- Migrasi `20261130000100_auth_profile_bootstrap.sql` membuat trigger kedua pada `auth.users` yang bertabrakan dengan `private.buat_profil_baru` (menulis peran `super_admin` yang tidak valid). Trigger itu dihapus oleh `20261201000400_unify_auth_profile_trigger.sql`.
- Folder `supabase/migrations` di repo belum memuat skema dasar; riwayat lengkap ada di Supabase (`fondasi_auth_peran_dan_rls`, `kompatibilitas_aplikasi_simpatik`, dst.).


## Status migrasi (branch supabase-data-migration)

- DataContext dan AuthContext pada branch ini menggunakan Supabase untuk data utama guru; interface useData/useAuth lama dipertahankan.
- Client `supabasePublic` dipakai untuk pendaftaran anonim siswa agar tidak memakai session staf yang tersimpan.
- Pendaftaran baru menulis `public.siswa` status `menunggu`; kelas dapat dibaca anon hanya untuk form pendaftaran.
- Login siswa menggunakan Edge Function `student-login` (verify_jwt=false), NISN + tanggal lahir, dan Magic Link token hash yang diverifikasi dengan `verifyOtp`. Fungsi mengecek status `disetujui`, menghubungkan `siswa.user_id`, dan memakai rate limit PostgreSQL lintas instance.
- Edge Function `student-registration` menangani NISN yang sudah ada secara aman tanpa membocorkan detail status siswa.
- Kedua Edge Function tersebut telah dideploy. Pengujian sesi login end-to-end masih menunggu siswa uji berstatus disetujui dan akses aplikasi.
- Migrasi `20261201000500_optimize_rls_policies_and_duplicate_indexes.sql` menggabungkan policy yang tumpang tindih, mempertahankan akses admin/staf/siswa, dan menambah indeks FK Google Forms.
- Migrasi `20261201000600_student_login_rate_limit_and_public_class_read.sql` menambah rate-limit server-only dan akses baca kelas anonim untuk form pendaftaran.
- Migrasi `20261201000700_exam_supabase_schema_completion.sql` menambah metadata soal/ujian dan kolom kontrol peserta yang dibutuhkan migrasi ujian.
- **Jangan replay** `20261130000100_auth_profile_bootstrap.sql`: file lama membuat trigger/fungsi bootstrap yang sengaja sudah dinetralkan/dihapus. Trigger aktif saat ini adalah `on_auth_user_created` dengan fungsi `private.buat_profil_baru`.
- Firebase masih dipakai oleh halaman/endpoint ujian dan Google Forms yang belum selesai dimigrasi. Jangan menghapus Firebase SDK, Firebase Admin, firestore.rules, atau Render Firebase env sebelum Task 3 dan tes selesai.

## Langkah manual pemilik (Google OAuth guru)

1. **Supabase Google Provider**: buka Dashboard project → Authentication → Providers → Google. Aktifkan provider dan isi Client ID serta Client Secret dari Google Cloud OAuth Web Client. Gunakan Redirect URL yang ditampilkan Supabase pada halaman provider sebagai Authorized redirect URI di Google Cloud.
2. **Redirect aplikasi**: Dashboard → Authentication → URL Configuration. Isi Site URL dengan alamat deployment PWA. Tambahkan alamat GitHub Pages dan Render (jika dipakai) ke Redirect URLs, termasuk URL callback yang digunakan aplikasi.
3. **Google Cloud OAuth consent**: buka Google Auth Platform → Branding/Audience/Data Access. Lengkapi nama aplikasi, kontak, domain sekolah dan audience. Jika External masih Testing, tambahkan akun guru/pemilik ke Test users. Scope Forms baca-saja `https://www.googleapis.com/auth/forms.body.readonly` hanya diperlukan untuk fitur impor Google Forms.
4. **Render (server)**: ketika endpoint Firebase selesai dimigrasi, set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret server, jangan gunakan prefix `VITE_`), dan `ALLOWED_ORIGINS`. Pada tahap migrasi sementara ini, `server.ts` masih menggunakan Firebase Admin; jangan hapus Firebase service-account env Render sebelum Task 3 selesai.

## Repo SIMPATIK lainnya

Repo **Simpatik for Students** dan **Simpatik for Counseling** akan memakai project Supabase yang sama (tidak membuat project baru). Frontend masing-masing memakai URL project dan publishable/anon key; service-role key tidak boleh ada di frontend. Role siswa hanya untuk portal siswa, role `guru_bk` untuk aplikasi konseling. Tabel `konseling` tetap dibatasi RLS kepada admin dan `guru_bk`; aplikasi konseling tidak boleh memperluas policy tersebut. Tabel siswa, ujian, dan peserta mengikuti policy/Edge Function sesuai peran.

## Advisor Supabase

Setelah migrasi 005, 006, dan 007, Security/Performance Advisor tidak menunjukkan temuan ERROR atau WARN. INFO `RLS enabled no policy` pada rate-limit private table dan tabel Google Forms server-only adalah disengaja (service-role/Edge Function saja). INFO `unused index` terjadi karena tabel data masih kosong dan index belum terpakai; jangan hapus massal sebelum aplikasi berjalan dengan data nyata.
