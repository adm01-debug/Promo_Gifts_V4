-- Rollback 20261209104000: reabre o bucket `avatars` e remove o caminho.

BEGIN;

UPDATE storage.buckets SET public = true WHERE id = 'avatars';

DROP POLICY IF EXISTS avatars_owner_select ON storage.objects;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage' AND tablename = 'objects'
       AND policyname = 'avatars_public_read'
  ) THEN
    CREATE POLICY avatars_public_read
      ON storage.objects
      FOR SELECT
      TO public
      USING (bucket_id = 'avatars' AND name IS NOT NULL AND length(name) > 0);
  END IF;
END $$;

ALTER TABLE public.profiles DROP COLUMN IF EXISTS avatar_path;

COMMIT;