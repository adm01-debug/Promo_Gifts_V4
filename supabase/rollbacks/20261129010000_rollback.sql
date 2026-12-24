-- Rollback de 20261129010000_mockup_assets_leitura_por_dono
-- Restaura a policy anterior (leitura por qualquer autenticado).

DROP POLICY IF EXISTS "Authenticated users can view mockup assets" ON storage.objects;
CREATE POLICY "Authenticated users can view mockup assets" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mockup-assets'
    AND name IS NOT NULL
    AND length(name) > 0
  );