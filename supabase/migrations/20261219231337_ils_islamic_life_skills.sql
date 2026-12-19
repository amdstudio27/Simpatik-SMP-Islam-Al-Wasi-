create table public.ils_materi (
  id uuid primary key default gen_random_uuid(),
  kategori text not null check (kategori in ('dzikir', 'taharah', 'bacaan_salat', 'doa')),
  judul text not null check (char_length(btrim(judul)) between 3 and 180),
  ringkasan text not null default '' check (char_length(ringkasan) <= 500),
  isi_arab text not null default '',
  isi_latin text not null default '',
  terjemahan text not null default '',
  penjelasan text not null default '',
  audio_path text,
  video_path text,
  video_url text check (video_url is null or video_url ~ '^https://'),
  urutan integer not null default 1 check (urutan > 0),
  status text not null default 'draft' check (status in ('draft', 'terbit', 'arsip')),
  dibuat_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create index ils_materi_publik_urutan_idx
  on public.ils_materi (kategori, urutan, dibuat_pada)
  where status = 'terbit';

alter table public.ils_materi enable row level security;

grant select on public.ils_materi to anon, authenticated;
grant insert, update, delete on public.ils_materi to authenticated;

create policy "ils materi publik baca terbit"
  on public.ils_materi for select to anon
  using (status = 'terbit');

create policy "ils materi pengguna baca terbit atau admin"
  on public.ils_materi for select to authenticated
  using (status = 'terbit' or (select private.is_admin()));

create policy "ils admin tambah materi"
  on public.ils_materi for insert to authenticated
  with check ((select private.is_admin()) and dibuat_oleh = (select auth.uid()));

create policy "ils admin ubah materi"
  on public.ils_materi for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "ils admin hapus materi"
  on public.ils_materi for delete to authenticated
  using ((select private.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ils-media',
  'ils-media',
  false,
  null,
  array['audio/mpeg','audio/mp4','audio/wav','audio/x-wav','audio/ogg','audio/webm','video/mp4','video/webm']::text[]
);

create policy "ils media publik baca materi terbit"
  on storage.objects for select to anon
  using (
    bucket_id = 'ils-media'
    and exists (
      select 1 from public.ils_materi m
      where m.status = 'terbit'
        and (m.audio_path = name or m.video_path = name)
    )
  );

create policy "ils media pengguna baca materi terbit atau admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'ils-media'
    and (
      exists (
        select 1 from public.ils_materi m
        where m.status = 'terbit'
          and (m.audio_path = name or m.video_path = name)
      )
      or (select private.is_admin())
    )
  );

create policy "ils admin unggah media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'ils-media' and (select private.is_admin()));

create policy "ils admin ubah media"
  on storage.objects for update to authenticated
  using (bucket_id = 'ils-media' and (select private.is_admin()))
  with check (bucket_id = 'ils-media' and (select private.is_admin()));

create policy "ils admin hapus media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'ils-media' and (select private.is_admin()));
