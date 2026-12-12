-- Rollback: 20261223110000_art_files_leitura_por_dono
-- Restaura a leitura ampla do bucket art-files por qualquer usuário autenticado
-- (estado anterior a 20261223110000). Reaplicável.
DROP POLICY IF EXISTS "art_files_auth_read_own_or_supervisor" ON storage.objects;
DROP POLICY IF EXISTS "art_files_auth_read" ON storage.objects;
CREATE POLICY "art_files_auth_read"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'art-files');
