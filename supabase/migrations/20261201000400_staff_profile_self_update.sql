-- Prevent staff from changing their own database authorization role.
-- Admins retain the ability to update teacher records; staff can update their
-- own identity fields only while their teacher-role value matches their profile.
drop policy if exists "admin dan pendidik ubah tenaga_pendidik" on public.tenaga_pendidik;
create policy "admin dan pendidik ubah tenaga_pendidik"
  on public.tenaga_pendidik
  for update
  to authenticated
  using (
    (select private.is_admin())
    or (id = (select auth.uid()))
  )
  with check (
    (select private.is_admin())
    or (
      id = (select auth.uid())
      and peran = (select private.peran_saya())
    )
  );
