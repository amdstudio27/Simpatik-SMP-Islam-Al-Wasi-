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
