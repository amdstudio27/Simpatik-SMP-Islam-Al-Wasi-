-- Satukan pembuat profil akun baru.
-- Dua trigger berjalan bersamaan di auth.users:
--   * on_auth_user_created            -> private.buat_profil_baru (menautkan guru berdasarkan email,
--                                        mendukung akun siswa buatan server, peran 'admin')
--   * on_auth_user_created_simp_atik  -> public.handle_new_simp_atik_user (menulis peran 'super_admin' yang
--                                        melanggar profil_peran_check dan menolak akun siswa non-sekolah)
-- Trigger kedua membuat login admin gagal sehingga dihapus (migrasi 20261130200000 di project Supabase).
drop trigger if exists on_auth_user_created_simp_atik on auth.users;
drop function if exists public.handle_new_simp_atik_user();
