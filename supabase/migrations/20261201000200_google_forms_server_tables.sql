-- Server-only Google Forms and exam grading tables for Supabase backend.
-- No client policies are intentionally added. RLS stays enabled.
create table if not exists public.google_form_exams (
 id text primary key, form_id text not null, title text not null, class_level text not null check(class_level in ('VII','VIII','IX')), subject text not null default '', status text not null default 'Draft', start_at timestamptz, end_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), metadata jsonb not null default '{}'::jsonb
);
create table if not exists public.google_form_exam_participants (
 exam_id text not null references public.google_form_exams(id) on delete cascade, student_id bigint not null references public.siswa(id) on delete cascade, blocked boolean not null default false, updated_at timestamptz not null default now(), primary key(exam_id,student_id)
);
create table if not exists public.google_form_participant_tokens (
 token_hash text primary key, exam_id text not null references public.google_form_exams(id) on delete cascade, form_id text not null, student_id bigint not null references public.siswa(id) on delete cascade, nisn text not null, student_name text not null, student_class text not null, class_level text not null check(class_level in ('VII','VIII','IX')), owner_uid text not null, expires_at timestamptz not null, created_at timestamptz not null default now(), used_at timestamptz, response_id text
);
create table if not exists public.google_form_results (
 id text primary key, exam_id text not null references public.google_form_exams(id) on delete cascade, form_id text not null, response_id text not null, student_id bigint not null references public.siswa(id) on delete cascade, student_name text not null, nisn text not null, class_name text not null, subject text not null default '', exam_title text not null, score numeric not null, total numeric not null check(total > 0), submitted_at timestamptz not null, metadata jsonb not null default '{}'::jsonb, unique(exam_id,student_id)
);
create table if not exists public.exam_attempts_legacy (
 id text primary key, owner_uid text not null, exam_id text not null, status text not null, answers jsonb not null default '{}'::jsonb, score numeric, total numeric, percent numeric, grading_issue text, graded_at timestamptz, updated_at timestamptz not null default now()
);
create index if not exists google_form_tokens_expiry_idx on public.google_form_participant_tokens(expires_at);
create index if not exists google_form_results_exam_idx on public.google_form_results(exam_id);
alter table public.google_form_exams enable row level security;
alter table public.google_form_exam_participants enable row level security;
alter table public.google_form_participant_tokens enable row level security;
alter table public.google_form_results enable row level security;
alter table public.exam_attempts_legacy enable row level security;
