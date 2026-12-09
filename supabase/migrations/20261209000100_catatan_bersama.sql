create table if not exists public.catatan_bersama (
  id uuid primary key default gen_random_uuid(),
  judul text not null check (char_length(btrim(judul)) between 3 and 180),
  tanggal date not null default current_date,
  agenda text not null default '' check (char_length(agenda) <= 5000),
  pembahasan text not null default '' check (char_length(pembahasan) <= 10000),
  keputusan text not null default '' check (char_length(keputusan) <= 5000),
  tindak_lanjut text not null default '' check (char_length(tindak_lanjut) <= 5000),
  dibuat_oleh uuid not null references auth.users(id) on delete cascade,
  nama_pembuat text not null check (char_length(btrim(nama_pembuat)) between 1 and 160),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create index if not exists catatan_bersama_tanggal_idx
  on public.catatan_bersama (tanggal desc, dibuat_pada desc);
create index if not exists catatan_bersama_pembuat_idx
  on public.catatan_bersama (dibuat_oleh);

alter table public.catatan_bersama enable row level security;
revoke all on table public.catatan_bersama from anon;
revoke all on table public.catatan_bersama from authenticated;
grant select, insert, update, delete on table public.catatan_bersama to authenticated;

drop policy if exists "staf baca catatan bersama" on public.catatan_bersama;
create policy "staf baca catatan bersama"
on public.catatan_bersama for select to authenticated
using ((select private.is_staf()));

drop policy if exists "staf buat catatan bersama" on public.catatan_bersama;
create policy "staf buat catatan bersama"
on public.catatan_bersama for insert to authenticated
with check ((select private.is_staf()) and dibuat_oleh = (select auth.uid()));

drop policy if exists "pembuat atau admin ubah catatan bersama" on public.catatan_bersama;
create policy "pembuat atau admin ubah catatan bersama"
on public.catatan_bersama for update to authenticated
using ((select private.is_staf()) and (dibuat_oleh = (select auth.uid()) or (select private.is_admin())))
with check ((select private.is_staf()) and (dibuat_oleh = (select auth.uid()) or (select private.is_admin())));

drop policy if exists "pembuat atau admin hapus catatan bersama" on public.catatan_bersama;
create policy "pembuat atau admin hapus catatan bersama"
on public.catatan_bersama for delete to authenticated
using ((select private.is_staf()) and (dibuat_oleh = (select auth.uid()) or (select private.is_admin())));
