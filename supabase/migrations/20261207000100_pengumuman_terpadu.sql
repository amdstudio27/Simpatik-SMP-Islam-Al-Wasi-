create table if not exists public.pengumuman (
  id uuid primary key default gen_random_uuid(),
  judul text not null check (char_length(btrim(judul)) between 4 and 160),
  isi text not null check (char_length(btrim(isi)) between 10 and 10000),
  kategori text not null default 'umum' check (kategori in ('umum','akademik','kegiatan','ujian','penting')),
  sasaran text[] not null default array['semua']::text[]
    check (cardinality(sasaran) > 0 and sasaran <@ array['semua','staf','siswa']::text[]),
  status text not null default 'draft' check (status in ('draft','terbit','arsip')),
  diterbitkan_pada timestamptz,
  kedaluwarsa_pada timestamptz,
  dibuat_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  check (kedaluwarsa_pada is null or diterbitkan_pada is null or kedaluwarsa_pada > diterbitkan_pada)
);

create index if not exists pengumuman_status_publish_idx
  on public.pengumuman (status, diterbitkan_pada desc);
create index if not exists pengumuman_sasaran_idx
  on public.pengumuman using gin (sasaran);

alter table public.pengumuman enable row level security;
grant select on public.pengumuman to anon, authenticated;
grant insert, update, delete on public.pengumuman to authenticated;

create policy "siswa baca pengumuman terbit"
on public.pengumuman for select to anon
using (
  status = 'terbit'
  and diterbitkan_pada is not null
  and diterbitkan_pada <= now()
  and (kedaluwarsa_pada is null or kedaluwarsa_pada > now())
  and (sasaran && array['semua','siswa']::text[])
);

create policy "staf baca pengumuman sesuai sasaran"
on public.pengumuman for select to authenticated
using (
  (
    (select private.is_staf())
    and (
      (status = 'terbit'
       and diterbitkan_pada is not null
       and diterbitkan_pada <= now()
       and (kedaluwarsa_pada is null or kedaluwarsa_pada > now())
       and (sasaran && array['semua','staf']::text[]))
      or (select private.peran_saya()) in ('admin','operator')
    )
  )
  or
  (
    status = 'terbit'
    and diterbitkan_pada is not null
    and diterbitkan_pada <= now()
    and (kedaluwarsa_pada is null or kedaluwarsa_pada > now())
    and (sasaran && array['semua','siswa']::text[])
  )
);

create policy "admin dan operator kelola pengumuman"
on public.pengumuman for all to authenticated
using ((select private.peran_saya()) in ('admin','operator'))
with check ((select private.peran_saya()) in ('admin','operator'));
