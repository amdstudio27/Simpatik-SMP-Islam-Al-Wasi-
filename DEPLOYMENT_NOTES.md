# Catatan Rilis SIMPATIK

## 13 November 2026

- Pencegahan pengerjaan ulang ujian yang sudah selesai berdasarkan identitas Firebase siswa.
- Integrasi penilaian otomatis ujian melalui Google Apps Script Web App.
- Pengiriman jawaban selesai untuk dinilai dan penampilan skor otomatis.
- Percobaan ulang sinkronisasi penilaian untuk pengerjaan tertunda saat koneksi pulih.
- Ujian baru memerlukan koneksi internet.

Catatan: hasil penilaian otomatis tetap perlu diverifikasi melalui satu ujian nyata setelah deployment.


## 30 November–1 December 2026 — Migrasi Supabase (branch PR #1)

- Backend data dan auth diarahkan ke Supabase. Firebase endpoints lama pada Express sudah dihentikan (HTTP 410) dan diganti Supabase Edge Functions.
- Build CI terbaru: TypeScript + 15 test lulus; production build lulus. Bundle JS besar (sekitar 1.8 MB sebelum gzip) menjadi warning optimasi, bukan build failure.
- Ujian SIMPATIK dan Google Form telah dipindahkan pada kode/Edge Function, namun belum diuji dengan akun guru/siswa nyata.
- Google Form webhook memerlukan secret dan trigger Apps Script yang harus dipasang manual oleh pemilik.
- Firebase dependencies, config, rules, dan file blueprint belum dihapus; pembersihan akhir menunggu pengujian manual.
