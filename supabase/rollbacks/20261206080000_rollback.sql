-- Rollback 20261206080000: reabre os buckets e desfaz as colunas de caminho.

UPDATE storage.buckets SET public = true WHERE id IN ('avatars', 'mockup-assets');

DROP POLICY IF EXISTS mockup_assets_owner_select ON storage.objects;
DROP POLICY IF EXISTS avatars_owner_select ON storage.objects;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage' AND tablename = 'objects'
       AND policyname = 'Anyone can view mockup assets'
  ) THEN
    CREATE POLICY "Anyone can view mockup assets"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'mockup-assets');
  END IF;
END $$;

ALTER TABLE public.mockups
  DROP COLUMN IF EXISTS asset_path,
  DROP COLUMN IF EXISTS layout_asset_path,
  DROP COLUMN IF EXISTS logo_asset_path;

ALTER TABLE public.profiles DROP COLUMN IF EXISTS avatar_path;