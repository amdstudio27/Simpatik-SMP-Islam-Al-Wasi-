# Catatan Rilis SIMPATIK

## 20 Desember 2026

- Presensi: kehadiran harian siswa kini satu status final per hari, diambil dari presensi dengan waktu simpan terbaru di antara semua mapel. Tiga guru mengisi di hari yang sama tetap dihitung satu hari.
- Beranda: kartu "Presensi Siswa Hari Ini" memakai status final harian dan menampilkan jumlah siswa yang belum diabsen.
- Rekap Kehadiran dipisah menjadi "Kehadiran Harian" (satuan hari) dan "Per Mapel" (satuan pertemuan, per semester).
- Perbaikan: tanggal bawaan form presensi memakai tanggal lokal (sebelumnya UTC sehingga salah hari sebelum 08.00 WITA).
- Perbaikan: data presensi diambil dengan filter server dan paginasi (sebelumnya bisa terpotong 1000 baris).
- Perbaikan: status siswa aktif di Beranda dibaca benar (database menyimpan 'disetujui').

Catatan: aturan "terbaru" memakai waktu simpan. Jika guru mengedit presensi lama, statusnya bisa menimpa presensi mapel lain pada hari itu.

## 13 November 2026

- Pencegahan pengerjaan ulang ujian yang sudah selesai berdasarkan identitas Firebase siswa.
- Integrasi penilaian otomatis ujian melalui Google Apps Script Web App.
- Pengiriman jawaban selesai untuk dinilai dan penampilan skor otomatis.
- Percobaan ulang sinkronisasi penilaian untuk pengerjaan tertunda saat koneksi pulih.
- Ujian baru memerlukan koneksi internet.

Catatan: hasil penilaian otomatis tetap perlu diverifikasi melalui satu ujian nyata setelah deployment.
