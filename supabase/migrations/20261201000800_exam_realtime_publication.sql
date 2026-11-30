-- Realtime untuk data ujian yang hanya dibaca staf melalui policy RLS.
begin;
alter publication supabase_realtime add table public.bank_soal;
alter publication supabase_realtime add table public.ujian;
alter publication supabase_realtime add table public.ujian_soal;
alter publication supabase_realtime add table public.ujian_peserta;
alter publication supabase_realtime add table public.ujian_jawaban;
commit;