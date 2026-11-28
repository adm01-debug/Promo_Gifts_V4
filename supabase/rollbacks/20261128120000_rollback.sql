-- Rollback: 20261128120000_drop_public_read_component_media.sql
-- Restaura a policy exatamente como estava antes da migration. ATENCAO: reabre
-- a leitura anonima de todo o bucket component-media. Use apenas para desfazer
-- a migration, nunca como estado desejado.

CREATE POLICY "Anyone can read component media"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'component-media'::text);