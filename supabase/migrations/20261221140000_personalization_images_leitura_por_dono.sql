-- Issue #4584 — arte do cliente (personalization-images) legível por qualquer
-- usuário autenticado.
--
-- Causa: o bucket é privado, mas as policies SELECT em storage.objects liberavam
-- o bucket INTEIRO (`bucket_id = 'personalization-images'`) para `authenticated`.
-- Qualquer conta logada conseguia listar/assinar o arte de qualquer cliente.
--
-- Correção: leitura passa a ser por dono. O primeiro segmento do path é o user_id
-- (a edge `secure-upload` grava em `verified/<user_id>/<folder>/...` desde esta
-- mesma PR). Staff autorizado continua lendo tudo pelo caminho de role.
--
-- Sem migração de dados: auditoria em 2026-12-21 mostrou o bucket com 0 objetos.
--
-- Rollback:
--   DROP POLICY IF EXISTS personalization_images_owner_select ON storage.objects;
--   DROP POLICY IF EXISTS personalization_images_staff_select ON storage.objects;
--   CREATE POLICY "Authenticated direct read personalization-images"
--     ON storage.objects FOR SELECT TO authenticated
--     USING (bucket_id = 'personalization-images');

DROP POLICY IF EXISTS "Authenticated direct read personalization-images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can read personalization-images" ON storage.objects;
DROP POLICY IF EXISTS "Direct read personalization-images" ON storage.objects;
DROP POLICY IF EXISTS personalization_images_owner_select ON storage.objects;
DROP POLICY IF EXISTS personalization_images_staff_select ON storage.objects;

-- Dono do arte: pasta raiz do objeto = auth.uid()
CREATE POLICY personalization_images_owner_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'personalization-images'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- Staff autorizado lê o arte de qualquer cliente: supervisor e acima
-- (`is_supervisor_or_above` cobre dev, supervisor e admin legado).
-- A função é SECURITY DEFINER com search_path fixo.
CREATE POLICY personalization_images_staff_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'personalization-images'
    AND public.is_supervisor_or_above((SELECT auth.uid()))
  );

COMMENT ON POLICY personalization_images_owner_select ON storage.objects IS
  'Issue #4584: leitura do arte de personalização restrita ao dono (pasta raiz = user_id).';
COMMENT ON POLICY personalization_images_staff_select ON storage.objects IS
  'Issue #4584: staff autorizado lê arte de personalização de qualquer cliente.';
