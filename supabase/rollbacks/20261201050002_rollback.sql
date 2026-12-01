-- Rollback de 20261201050002_drop_art_files_quotes_public_read
-- Recria a policy exatamente como está em produção em 2026-12-01
-- (pg_policies: SELECT, PERMISSIVE, {public},
--  qual = ((bucket_id = 'art-files'::text) AND (name ~~ 'quotes/%'::text))).
-- NAO usar em condições normais: anon volta a listar e baixar os PDFs de proposta.

DROP POLICY IF EXISTS "art_files_quotes_public_read" ON storage.objects;
CREATE POLICY "art_files_quotes_public_read"
ON storage.objects
AS PERMISSIVE
FOR SELECT
TO public
USING ((bucket_id = 'art-files'::text) AND (name ~~ 'quotes/%'::text));
