-- Allow an active Guru Wali to release only their own student assignment.
-- ILS progress rows are intentionally untouched and remain available for future reassignment.
create policy "guru wali lepas penugasan siswa sendiri"
  on public.guru_wali_siswa
  for delete
  to authenticated
  using (
    guru_id = (select auth.uid())
    and (select private.peran_saya()) in ('guru', 'wali_kelas')
    and exists (
      select 1
      from public.tenaga_pendidik teacher
      where teacher.id = (select auth.uid())
        and teacher.status = 'aktif'
    )
  );
