-- Migration: 20261209070000_fornecedores_pipeline_3_fecha_leituras
-- Fecha duas leituras abertas demais do pipeline de fornecedores (vídeos e imagens XBZ).
--
-- Rollback: supabase/rollbacks/20261209070000_rollback.sql
-- (recria a policy aberta e devolve EXECUTE ao anon; nenhum dado é tocado.)
--
-- Medido ao vivo em 2026-12-09 (`doufsxqlfjyuvxuezpln`):
--   1. public.fn_video_queue_stats(text) — SECURITY INVOKER, ACL com anon=X. A função só
--      devolve contadores da fila de vídeos e agora tem tela (card em /admin/video-variantes,
--      src/hooks/admin/useVideoQueueStats.ts), que só roda logada. anon nunca precisou chamar;
--      a RLS de video_import_queue já barrava os dados, mas o EXECUTE aberto expunha o RPC.
--   2. public.xbz_upload_mapping — policy `xbz_upload_mapping_auth_read` com USING (true) para
--      `authenticated`: qualquer vendedor logado lia 42 mil URLs de origem do fornecedor e IDs
--      do Cloudflare. A irmã `xbz_gallery_staging` já restringe a is_admin_or_above
--      (policy admin_read_xbz_gallery_staging). Escrita/colheita da tabela é feita por funções
--      do dono (fn_xbz_dispatch_image_batch, fn_xbz_harvest_image_batch) e service_role, que não
--      passam pela policy de SELECT. Nenhum código de src/ ou supabase/functions lê a tabela.
--
-- Fora desta migration (de propósito): CHECK de status e retenção de linhas 'stale'/'uploaded'
-- de xbz_upload_mapping mexem em fn_xbz_recover_stale, que a PR #4673 reescreve — ficam para
-- depois dela; nada é apagado aqui.

BEGIN;

REVOKE EXECUTE ON FUNCTION public.fn_video_queue_stats(text) FROM anon;

DROP POLICY IF EXISTS xbz_upload_mapping_auth_read ON public.xbz_upload_mapping;
DROP POLICY IF EXISTS admin_read_xbz_upload_mapping ON public.xbz_upload_mapping;
CREATE POLICY admin_read_xbz_upload_mapping ON public.xbz_upload_mapping
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT (SELECT auth.uid()))));

COMMIT;
