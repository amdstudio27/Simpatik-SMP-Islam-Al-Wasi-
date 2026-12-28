CREATE OR REPLACE FUNCTION public.cegah_riwayat_semester_ganda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.tahun_ajaran_id IS NOT DISTINCT FROM OLD.tahun_ajaran_id
     AND NEW.semester IS NOT DISTINCT FROM OLD.semester THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(NEW.tahun_ajaran_id::text || ':' || NEW.semester, 0)
  );

  IF EXISTS (
    SELECT 1
      FROM public.riwayat_semester AS existing
     WHERE existing.tahun_ajaran_id = NEW.tahun_ajaran_id
       AND existing.semester = NEW.semester
       AND existing.id IS DISTINCT FROM NEW.id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23505',
      MESSAGE = 'Semester tersebut sudah tercatat pada riwayat tahun ajaran.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cegah_riwayat_semester_ganda ON public.riwayat_semester;

CREATE TRIGGER trg_cegah_riwayat_semester_ganda
BEFORE INSERT OR UPDATE OF tahun_ajaran_id, semester
ON public.riwayat_semester
FOR EACH ROW
EXECUTE FUNCTION public.cegah_riwayat_semester_ganda();