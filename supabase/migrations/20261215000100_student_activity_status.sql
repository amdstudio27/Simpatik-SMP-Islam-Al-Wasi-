-- Keep account approval separate from a student's school activity status.
ALTER TABLE public.siswa
  ADD COLUMN IF NOT EXISTS is_aktif boolean NOT NULL DEFAULT true;

-- These three students were explicitly identified by the school as inactive.
UPDATE public.siswa
SET is_aktif = false
WHERE id IN (71, 125, 121)
  AND kelas_id IN (SELECT id FROM public.kelas WHERE tingkat = 7);
