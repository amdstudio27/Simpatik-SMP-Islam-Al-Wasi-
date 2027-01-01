-- Shared, isolated relational storage for SIMPATIK's simulation mode.
-- Production tables remain untouched; simulation foreign keys point to production
-- master data and to the corresponding simulation table for transactional relations.

create table public.simulasi_mode_pengguna (
  user_id uuid primary key references auth.users(id) on delete cascade,
  aktif boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.simulasi_mode_pengguna enable row level security;
revoke all on table public.simulasi_mode_pengguna from anon, authenticated;
grant select, insert, update, delete on table public.simulasi_mode_pengguna to authenticated;

create policy "pengguna kelola mode simulasi sendiri"
on public.simulasi_mode_pengguna
for all
to authenticated
using (
  user_id = (select auth.uid())
  and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
)
with check (
  user_id = (select auth.uid())
  and coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
);

do $$
declare
  source_table text;
  simulation_table text;
  simulation_tables text[] := array[
    'absensi',
    'catatan_jurnal_siswa',
    'jurnal_guru',
    'catatan_perilaku',
    'konseling',
    'penilaian',
    'penilaian_siswa',
    'jadwal_pelajaran',
    'nilai',
    'capaian_kompetensi',
    'capaian_siswa',
    'catatan_wali_kelas',
    'simpatik_capaian_mapel',
    'simpatik_nilai_rapor',
    'simpatik_catatan_siswa',
    'prestasi_siswa',
    'penilaian_ekstrakurikuler',
    'setoran_guru_wali',
    'evaluasi',
    'evaluasi_pertanyaan',
    'evaluasi_jawaban',
    'catatan_bersama'
  ];
  relation record;
  constraint_sql text;
  sequence_name text;
begin
  -- Clone columns, defaults, identity definitions, checks, primary/unique keys
  -- and indexes. Triggers are deliberately not copied.
  foreach source_table in array simulation_tables loop
    if to_regclass(format('public.%I', source_table)) is null then
      raise exception 'Tabel sumber public.% tidak ditemukan; migrasi dibatalkan.', source_table;
    end if;

    simulation_table := 'simulasi_' || source_table;
    execute format(
      'create table public.%I (like public.%I including all)',
      simulation_table,
      source_table
    );
    execute format('alter table public.%I enable row level security', simulation_table);
    execute format('revoke all on table public.%I from anon, authenticated', simulation_table);
    execute format(
      'grant select, insert, update, delete on table public.%I to authenticated',
      simulation_table
    );
    execute format(
      'create policy %I on public.%I for all to authenticated using (
        (select auth.uid()) is not null
        and coalesce((select (auth.jwt() ->> ''is_anonymous'')::boolean), false) = false
      ) with check (
        (select auth.uid()) is not null
        and coalesce((select (auth.jwt() ->> ''is_anonymous'')::boolean), false) = false
      )',
      simulation_table || '_shared_access',
      simulation_table
    );

    -- Identity columns get independent sequence grants. LIKE INCLUDING IDENTITY
    -- creates their sequences independently from production.
    for relation in
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = simulation_table
        and is_identity = 'YES'
    loop
      sequence_name := pg_get_serial_sequence(
        format('public.%I', simulation_table),
        relation.column_name
      );
      if sequence_name is not null then
        execute format('grant usage, select on sequence %s to authenticated', sequence_name);
      end if;
    end loop;
  end loop;

  -- Recreate foreign keys. References between transactional tables are redirected
  -- to simulation copies; references to students/classes/subjects/staff remain
  -- read-only references to production master data.
  for relation in
    select
      constraint_row.oid,
      constraint_row.conname,
      source_relation.relname as source_table,
      referenced_schema.nspname as referenced_schema,
      referenced_relation.relname as referenced_table
    from pg_constraint constraint_row
    join pg_class source_relation on source_relation.oid = constraint_row.conrelid
    join pg_namespace source_schema on source_schema.oid = source_relation.relnamespace
    join pg_class referenced_relation on referenced_relation.oid = constraint_row.confrelid
    join pg_namespace referenced_schema on referenced_schema.oid = referenced_relation.relnamespace
    where constraint_row.contype = 'f'
      and source_schema.nspname = 'public'
      and source_relation.relname = any(simulation_tables)
  loop
    constraint_sql := pg_get_constraintdef(relation.oid, true);
    if relation.referenced_schema = 'public'
      and relation.referenced_table = any(simulation_tables) then
      constraint_sql := replace(
        constraint_sql,
        format('REFERENCES public.%I', relation.referenced_table),
        format('REFERENCES public.%I', 'simulasi_' || relation.referenced_table)
      );
    end if;

    execute format(
      'alter table public.%I add constraint %I %s',
      'simulasi_' || relation.source_table,
      relation.conname,
      constraint_sql
    );
  end loop;
end;
$$;

comment on table public.simulasi_mode_pengguna is
  'Preferensi Mode Simulasi per akun; data transaksi simulasi disimpan bersama pada tabel simulasi_*.';
comment on table public.simulasi_absensi is
  'Salinan struktur presensi untuk ruang simulasi bersama; tidak berisi data produksi.';

notify pgrst, 'reload schema';
