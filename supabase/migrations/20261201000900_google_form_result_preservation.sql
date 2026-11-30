-- Preserve Google Form results after exam metadata deletion; controls and tokens remain server-only.
begin;
alter table public.google_form_results alter column exam_id drop not null;
alter table public.google_form_results drop constraint google_form_results_exam_id_fkey;
alter table public.google_form_results add constraint google_form_results_exam_id_fkey foreign key (exam_id) references public.google_form_exams(id) on delete set null;
create unique index if not exists idx_google_form_results_form_response on public.google_form_results(form_id,response_id);
create index if not exists idx_google_form_results_student on public.google_form_results(student_id,submitted_at desc);
commit;