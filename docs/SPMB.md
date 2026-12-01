# SPMB SIMPATIK

## Tautan formulir publik

[Formulir SPMB](https://amdstudio27.github.io/Simpatik-SMP-Islam-Al-Wasi-/?spmb=1)

Calon siswa tidak perlu membuat akun SIMPATIK untuk mengirim pendaftaran.

## Alur

1. Calon siswa/orang tua mengisi biodata dan memilih tahun ajaran.
2. Unggah Kartu Keluarga, Akta Kelahiran, dan Pas Foto (wajib). Rapor (opsional).
3. Formulir mengunggah berkas ke bucket private `spmb-berkas`, lalu mengirim data lewat RPC Supabase.
4. Sistem menampilkan nomor pendaftaran setelah pengiriman berhasil.
5. Admin, Operator, atau Kepala Sekolah membuka menu **SPMB** untuk meninjau data dan dokumen.
6. Petugas dapat meminta perbaikan, menolak, atau menerima calon siswa.
7. Penerimaan memasukkan data ke master `siswa` dengan status `menunggu`. Penempatan kelas dan aktivasi akses SIMPATIK for Students merupakan tahap berikutnya.

## Status pendaftaran

- `menunggu_verifikasi`: pendaftaran baru menunggu pemeriksaan.
- `perlu_perbaikan`: sekolah meminta koreksi data/berkas.
- `diterima`: diterima dan data dipindahkan ke master siswa.
- `ditolak`: pendaftaran ditolak.

## Keamanan data

- Table pendaftar tidak dapat dibaca atau diubah oleh pengunjung publik.
- Pengiriman data dilakukan melalui RPC dengan validasi server-side.
- Berkas berada pada bucket private, bukan URL publik.
- Akses dashboard dan berkas dibatasi untuk Super Admin, Operator, dan Kepala Sekolah.
- RPC penerimaan memeriksa duplikasi NISN serta nama/tanggal lahir, lalu menambahkan siswa dan mengubah status pendaftar dalam satu transaksi.

## Belum termasuk tahap pertama

- CAPTCHA/rate limiting anti-spam.
- Pelacakan status pendaftaran mandiri oleh orang tua.
- Notifikasi otomatis melalui WhatsApp/email.
- Aktivasi akun siswa dan penempatan kelas otomatis.
