-- Preserve production's active academic period defaults in the simulation workspace.
-- The trigger only reads public.pengaturan_sekolah; it writes to simulation rows.
create trigger isi_semester
before insert or update on public.simulasi_catatan_perilaku
for each row execute function public.isi_semester_aktif();

create trigger isi_semester
before insert or update on public.simulasi_konseling
for each row execute function public.isi_semester_aktif();

create trigger isi_semester
before insert or update on public.simulasi_setoran_guru_wali
for each row execute function public.isi_semester_aktif();
