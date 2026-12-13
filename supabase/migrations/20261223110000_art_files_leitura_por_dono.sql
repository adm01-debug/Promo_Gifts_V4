-- Migration: 20261223110000_art_files_leitura_por_dono
-- Fecha a leitura cruzada entre vendedores no bucket art-files (PDFs de proposta).
--
-- Causa: a policy art_files_auth_read (criada por 20261108235500 e mantida por
-- 20261201050002) é FOR SELECT TO authenticated com `bucket_id = 'art-files'`
-- apenas. Qualquer usuário logado assina (createSignedUrl) e baixa o PDF da
-- proposta de qualquer outro vendedor — preço, desconto, margem, cliente e
-- condições comerciais do orçamento. O bucket é privado desde 20261201050002,
-- então o vazamento não é anônimo, mas segue de vendedor para vendedor.
--
-- Verificado ao vivo (produção doufsxqlfjyuvxuezpln, 2026-12-23):
--   storage.objects em art-files: 3 objetos, todos `quotes/<quote_id>/proposta-*.pdf`,
--   todos com `owner` preenchido; nenhum objeto sem owner.
--   `(storage.foldername(name))[1]` é o quote_id, NÃO o vendedor: por isso a
--   guarda é por `owner` (gravado pelo Storage no upload) e não por pasta.
--   Único consumidor do bucket no código: upload + createSignedUrl do PDF em
--   QuoteActionHandlers.ts:156-168 e QuoteBitrixSync.ts:142-156.
--   O link enviado ao cliente/Bitrix é URL assinada com TTL — não depende desta
--   policy, que só governa o acesso autenticado pela API do Storage.
--
-- Regra: lê quem enviou (`owner = auth.uid()`), supervisor ou acima, e o legado
-- sem owner (hoje 0 objetos). Upload/UPDATE/DELETE já eram por owner e não mudam.
--
-- Rollback: supabase/rollbacks/20261223110000_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT policyname, roles FROM pg_policies
--    WHERE schemaname='storage' AND tablename='objects' AND qual LIKE '%art-files%'
--      AND cmd='SELECT';  -- só art_files_auth_read_own_or_supervisor {authenticated}
DROP POLICY IF EXISTS "art_files_auth_read" ON storage.objects;
DROP POLICY IF EXISTS "art_files_auth_read_own_or_supervisor" ON storage.objects;
CREATE POLICY "art_files_auth_read_own_or_supervisor"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'art-files'
  AND (
    owner = (SELECT auth.uid())
    OR owner IS NULL
    OR is_supervisor_or_above((SELECT auth.uid()))
  )
);
