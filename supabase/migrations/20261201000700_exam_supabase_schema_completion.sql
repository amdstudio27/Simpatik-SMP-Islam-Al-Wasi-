-- Kolom pelengkap untuk migrasi Ujian SIMPATIK dan kontrol Ujian Google Form.
-- Tabel ujian/soal/jawaban tetap RLS staf-only; siswa akan memakai Edge Functions.
begin;

alter table public.bank_soal
  add column if not exists judul_paket text,
  add column if not exists kelas_id bigint references public.kelas(id) on delete set null,
  add column if not exists tahun_ajaran_id bigint references public.tahun_ajaran(id) on delete set null,
  add column if not exists semester text,
  add column if not exists sumber text not null default 'manual',
  add column if not exists sumber_form_id text;
alter table public.bank_soal
  add constraint bank_soal_semester_check
    check (semester is null or semester in ('Ganjil','Genap')),
  add constraint bank_soal_sumber_check
    check (sumber in ('manual','google_form'));

alter table public.ujian
  add column if not exists kelas_id bigint references public.kelas(id) on delete restrict;

alter table public.ujian_peserta
  add column if not exists total numeric,
  add column if not exists percent numeric,
  add column if not exists grading_issue text,
  add column if not exists graded_at timestamptz;

alter table public.google_form_exam_participants
  add column if not exists reset_version integer not null default 0,
  add column if not exists owner_uid uuid,
  add column if not exists started_at timestamptz,
  add column if not exists completed_at timestamptz;
alter table public.google_form_participant_tokens
  add column if not exists reset_version integer not null default 0;

create index if not exists idx_bank_soal_kelas on public.bank_soal(kelas_id);
create index if not exists idx_bank_soal_tahun on public.bank_soal(tahun_ajaran_id);
create index if not exists idx_ujian_kelas on public.ujian(kelas_id);
create index if not exists idx_google_form_participant_owner on public.google_form_exam_participants(owner_uid);
create index if not exists idx_google_form_tokens_reset on public.google_form_participant_tokens(exam_id,student_id,reset_version);

commit;
