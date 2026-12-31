-- Align the extracurricular master list with the school's official three activities.
-- Preserve existing row identities; only correct the two mismatched labels.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.ekstrakurikuler) <> 3
     OR (SELECT count(*) FROM public.ekstrakurikuler WHERE nama = 'Pramuka') <> 1
     OR (SELECT count(*) FROM public.ekstrakurikuler WHERE nama = 'Tahfidz') <> 1
     OR (SELECT count(*) FROM public.ekstrakurikuler WHERE nama = 'Olahraga') <> 1
     OR EXISTS (
       SELECT 1 FROM public.ekstrakurikuler
       WHERE nama IN ('OSIS', 'Tahfiz Quran')
     ) THEN
    RAISE EXCEPTION 'Daftar ekstrakurikuler berubah; migrasi dihentikan agar tidak menimpa data yang tidak sesuai.';
  END IF;

  UPDATE public.ekstrakurikuler
     SET nama = CASE nama
       WHEN 'Tahfidz' THEN 'Tahfiz Quran'
       WHEN 'Olahraga' THEN 'OSIS'
     END
   WHERE nama IN ('Tahfidz', 'Olahraga');
END;
$$;
