-- Migration: 20261129010000_mockup_assets_leitura_por_dono
-- P0 (auditoria 2026-11-28, item 44) -- a policy de SELECT do bucket
-- `mockup-assets` liberava para QUALQUER autenticado a listagem e a leitura de
-- TODOS os arquivos do bucket, sem checagem de dono:
--   "Authenticated users can view mockup assets"
--   USING (bucket_id = 'mockup-assets' AND name IS NOT NULL AND length(name) > 0)
--
-- O bucket e public=true (a URL publica e o contrato de `getPublicUrl` usado em
-- src/lib/mockup-storage.ts), mas a policy de storage.objects governa o acesso
-- autenticado via API (list/download), nao a URL publica. Restringir o SELECT
-- por pasta de dono NAO quebra a URL publica e NAO quebra o app:
--   src/hooks/mockup/useClientMockups.ts ja assina as miniaturas com
--   createSignedUrl(), e o upload grava sempre em "<uid>/...".
--
-- Supervisores (is_supervisor_or_above, mesmo predicado ja usado nas policies
-- de mockup-art-files) seguem podendo listar tudo, preservando o fluxo de
-- revisao de mockups de outros vendedores.
--
-- Rollback: supabase/rollbacks/20261129010000_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply (deve retornar 1 linha, qual com auth.uid()):
--   SELECT qual FROM pg_policies
--   WHERE schemaname='storage' AND tablename='objects'
--     AND policyname='Authenticated users can view mockup assets';

DROP POLICY IF EXISTS "Authenticated users can view mockup assets" ON storage.objects;
CREATE POLICY "Authenticated users can view mockup assets" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mockup-assets'
    AND (
      ( SELECT auth.uid() AS uid)::text = (storage.foldername(name))[1]
      OR public.is_supervisor_or_above(auth.uid())
    )
  );