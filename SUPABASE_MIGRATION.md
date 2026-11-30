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


## Perkembangan migrasi ujian (Tahap 3, masih berlangsung)

- `student-exam` Edge Function telah dideploy dengan JWT verification. Siswa mengambil daftar ujian sesuai kelas, memulai/melanjutkan attempt, menyimpan jawaban, dan submit. Fungsi server mengambil snapshot kunci dan menghitung nilai; response siswa tidak menyertakan kunci.
- `admin-exam-grading` Edge Function telah dideploy dengan JWT verification dan pemeriksaan role dari tabel `profil`. Digunakan untuk pemeriksaan ulang nilai staf.
- Halaman `ExamPage` mulai memakai repository Supabase untuk bank soal, paket ujian, hasil, ekspor, dan regrade. Data ujian realtime publication ditambahkan untuk tabel bank soal, ujian, snapshot, peserta, jawaban.
- Portal siswa SIMPATIK exam memakai `StudentExamPage` dan Edge Function; link ujian mengarah ke portal siswa. Mode offline menyimpan jawaban lokal; nilai server belum tersedia sampai sinkronisasi. Bila submission offline terlambat setelah deadline, server hanya menilai jawaban yang sempat tersimpan di server (perlu tiket offline aman untuk mendukung penuh).
- Google Form admin page dan portal siswa mulai menggunakan Edge Functions `google-form-admin` dan `google-form-student`. Tabel server-only tetap tanpa policy client.
- `google-form-webhook` Edge Function telah dideploy dengan `verify_jwt=false`, tetapi memerlukan secret webhook yang harus dipasang pemilik. Fungsi SQL private `consume_google_form_result` menyimpan hasil dan mengonsumsi token secara atomik; hasil tetap tersimpan bila metadata ujian dihapus.
- `apps-script/Code.gs` telah diganti dengan trigger `onFormSubmit` yang mengirim score/total dan token peserta ke Supabase webhook. Script belum dipasang atau diuji pada Form Google sebenarnya.
- Migrasi 007 melengkapi metadata bank soal/ujian dan kontrol peserta, 008 mengaktifkan realtime pada tabel ujian, 009 mempertahankan hasil Google Form ketika exam dihapus, dan 010 menambahkan konsumsi webhook atomik.
- **Masih belum selesai:** build/test terakhir belum lulus setelah perubahan ujian; login/akses admin/guru, create exam, submit/grade, Google Form webhook, Apps Script trigger, serta offline submit belum diuji end-to-end dengan data siswa nyata.

## Manual setup Google Forms webhook (pemilik)

1. Supabase Dashboard → Edge Functions → Secrets: buat secret `GOOGLE_FORM_WEBHOOK_SECRET` (string acak panjang, jangan gunakan password akun). Secret ini tidak boleh ada di kode frontend.
2. Buka Apps Script project yang terikat pada Google Form kuis. Ganti `Code.gs` dengan versi repo branch `supabase-data-migration`.
3. Apps Script → Project Settings → Script Properties, tambahkan:
   - `SUPABASE_WEBHOOK_URL` = `https://kionzmyjgcjxbzuxacfp.supabase.co/functions/v1/google-form-webhook`
   - `SIMPATIK_WEBHOOK_SECRET` = secret yang sama dengan langkah 1
   - `TOKEN_ITEM_TITLE` = kata pada judul field token peserta (default: `token peserta`)
4. Pastikan Google Form adalah Quiz dan field token peserta sudah dibuat dengan prefill marker `SIMPATIK_CODE_PREFILL` pada tautan yang disimpan di SIMPATIK.
5. Apps Script pilih fungsi `installFormSubmitTrigger` → Run, izinkan akses. Trigger `onFormSubmit` akan dibuat. Ulangi untuk setiap Form jika masing-masing memiliki Script project sendiri.
6. Lakukan ujian percobaan dengan siswa uji yang disetujui. Pastikan hasil masuk ke tabel `google_form_results` dan peserta tidak dapat mengirim ulang token.

## Edge Functions ujian yang dideploy

| Function | JWT | Akses |
|---|---|---|
| `student-login` | false | Login siswa NISN + tanggal lahir, validasi di fungsi |
| `student-registration` | false | Pendaftaran/pembaruan pendaftar siswa yang aman |
| `student-exam` | true | Daftar, mulai, simpan, submit, hasil ujian SIMPATIK; penilaian server |
| `admin-exam-grading` | true | Regrade oleh staf |
| `google-form-admin` | true | CRUD, kontrol peserta, hasil Ujian Form oleh staf |
| `google-form-student` | true | Daftar ujian siswa, token, status |
| `google-form-webhook` | false | Hasil Google Form melalui shared secret; secret belum diset pemilik |


- Migrasi 011 membuka wrapper RPC webhook di schema public dengan execute hanya untuk service_role; 012 menambahkan guard owner_uid agar token webhook tidak dapat dipakai bila kontrol peserta kehilangan pemilik.
- `admin-exam-participant-control` Edge Function telah dideploy (JWT staf): blokir, buka blokir (memulai ulang sesi), dan reset jawaban/hasil peserta ujian SIMPATIK.
- `server.ts` kini tidak memakai Firebase Admin dan menandai endpoint lama sebagai 410 Gone, dengan penjelasan pengganti Supabase Edge Function. `server/examGradingService.ts` dan test lama dihapus; Firebase dependencies/config/rules masih dipertahankan sampai pengujian manual dan cleanup tahap akhir.


## Integrasi repo PWA sekolah lainnya (kerangka)

Repo `SIMPATIK for Students` dan `SIMPATIK for Counseling` nantinya tidak membuat database/project Supabase baru. Keduanya memakai project yang sama:

- URL: `https://kionzmyjgcjxbzuxacfp.supabase.co`
- Publishable/anon key: ambil dari Supabase Dashboard → Project Settings → API Keys; gunakan key publik di frontend, jangan service_role.
- Frontend variables: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Siswa memakai role `siswa` dan tabel `siswa`; akses ujian siswa melalui Edge Functions (bukan REST untuk kunci jawaban).
- Repo Counseling memakai role `guru_bk`; tabel terkait: `konseling`, `catatan_perilaku`, `siswa`, `kelas`. RLS pada `konseling` membatasi akses hanya admin dan guru_bk; jangan melonggarkan policy untuk mengatasi error.
- Data umum yang relevan untuk kedua repo: `kelas`, `rombel`, `tahun_ajaran`, `mapel`, `siswa`. Baca policy/RLS terlebih dahulu sebelum membuat modul baru.



## Langkah manual pemilik (wajib sebelum tes login/webhook)

### Google login guru
1. Supabase Dashboard → **Authentication → Providers → Google**. Aktifkan provider; isi OAuth Client ID dan Client Secret dari Google Cloud Console.
2. Supabase Dashboard → **Authentication → URL Configuration**. Tambahkan URL GitHub Pages dan URL Render yang dipakai sekolah ke Redirect URLs. Jangan menebak URL Render; gunakan URL service yang aktif.
3. Google Cloud Console → OAuth consent screen. Untuk impor Google Forms, pastikan scope read-only `https://www.googleapis.com/auth/forms.body.readonly` disetujui. Aplikasi tidak membaca jawaban siswa dari Forms API.

### Render
4. Render → service SIMPATIK → Environment: isi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` (server-only), `ALLOWED_ORIGINS` dengan URL PWA yang tepat. Jangan pernah mengisi key ini di variabel `VITE_*`.

### Google Forms hasil webhook
5. Supabase Dashboard → Edge Functions → Secrets: buat `GOOGLE_FORM_WEBHOOK_SECRET` dengan string acak panjang.
6. Apps Script terikat pada Google Form → Project Settings → Script Properties: `SUPABASE_WEBHOOK_URL` = `https://kionzmyjgcjxbzuxacfp.supabase.co/functions/v1/google-form-webhook`, `SIMPATIK_WEBHOOK_SECRET` = secret langkah 5, dan (opsional) `TOKEN_ITEM_TITLE` sesuai judul kolom token di form.
7. Pastikan Form adalah Quiz, punya kolom token peserta yang di-prefill, kemudian jalankan `installFormSubmitTrigger` satu kali dan berikan izin. Tes dengan siswa uji; jangan gunakan data siswa nyata untuk tes pertama.



## Catatan migrasi Auth historis

File `supabase/migrations/20261130000100_auth_profile_bootstrap.sql` sudah dinetralkan menjadi `select 1`. Jangan replay file historis ini. Trigger lama `on_auth_user_created_simp_atik` dan fungsi publik `handle_new_simp_atik_user` tidak boleh dibuat kembali. Project aktif menggunakan trigger private `buat_profil_baru` dengan role yang sesuai constraint saat ini. Migrasi historis database tetap dicatat pada project Supabase; file migration folder belum merupakan bootstrap lengkap untuk project kosong.
