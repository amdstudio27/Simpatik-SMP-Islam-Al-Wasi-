create table public.simulasi_semester (
  id uuid primary key default gen_random_uuid(),
  nama text not null default 'Semester Simulasi'
    check (char_length(btrim(nama)) between 3 and 120),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.simulasi_semester is
  'Ruang data uji terisolasi untuk simulasi aplikasi; tidak terhubung ke data semester produksi.';

alter table public.simulasi_semester enable row level security;

revoke all on table public.simulasi_semester from anon, authenticated;
grant select, insert, update, delete on table public.simulasi_semester to authenticated;

create policy "admin kelola data simulasi semester"
on public.simulasi_semester
for all
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

insert into public.simulasi_semester (nama)
values ('Semester Simulasi');
