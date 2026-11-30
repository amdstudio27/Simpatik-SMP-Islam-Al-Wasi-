# SIMPATIK SMP Islam Al-Wasi’

Aplikasi PWA untuk pengelolaan akademik, siswa, guru, absensi, jurnal, penilaian, konseling, dan ujian.

## Backend

SIMPATIK sedang dimigrasikan dari Firebase ke **Supabase**. Project yang dipakai (semua PWA sekolah berbagi project yang sama):

- Supabase project ref: `kionzmyjgcjxbzuxacfp`
- URL: `https://kionzmyjgcjxbzuxacfp.supabase.co`
- Dashboard: https://supabase.com/dashboard/project/kionzmyjgcjxbzuxacfp
- Branch migrasi: `supabase-data-migration`
- PR: https://github.com/amdstudio27/Simpatik-SMP-Islam-Al-Wasi-/pull/1

## Environment

**Frontend** (GitHub Pages / PWA):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable/anon key; tidak boleh service_role)
- `VITE_GOOGLE_CLIENT_ID` (hanya untuk impor Google Forms, scope read-only)

**Server Render** (server-only):
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (secret, tidak pernah dimasukkan ke VITE_*)
- `ALLOWED_ORIGINS`
- `GEMINI_API_KEY` (jika fitur AI digunakan)

Jangan commit secret ke repo.

## Development

```bash
npm install
npm run lint
npm run build
npm run dev
```

`npm run lint` menjalankan TypeScript check dan tests.

## Migrasi

Dokumentasi pemetaan tabel, RLS, Edge Functions, langkah manual, dan status migrasi berada di [SUPABASE_MIGRATION.md](./SUPABASE_MIGRATION.md).

## PWA sekolah lainnya

Repo **SIMPATIK for Students** dan **SIMPATIK for Counseling** nantinya menggunakan Supabase project yang sama. Gunakan URL dan publishable key yang sama, tetapi akses berdasarkan role/RLS. Tidak membuat project Supabase baru.

## Status migrasi

- Master data dan modul akademik: kode DataContext diarahkan ke Supabase.
- Ujian SIMPATIK: Edge Function server untuk peserta, jawaban, grading dan kontrol guru.
- Ujian Google Form: Edge Function admin/siswa dan webhook Apps Script.
- Build/test CI terbaru lulus, tetapi alur login, CRUD, ujian, dan webhook belum diuji end-to-end dengan akun guru/siswa nyata.
- Firebase dependencies/config/rules masih dipertahankan sampai pengujian manual selesai; endpoint Firebase lama pada server sudah retired.
