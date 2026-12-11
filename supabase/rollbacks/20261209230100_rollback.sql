-- Rollback: 20261209230100_fornecedores_pipeline_3_fecha_leituras
-- Devolve o estado anterior: EXECUTE de fn_video_queue_stats para anon e a policy de leitura
-- aberta a qualquer usuário logado em xbz_upload_mapping. Nenhum dado é tocado.
BEGIN;
GRANT EXECUTE ON FUNCTION public.fn_video_queue_stats(text) TO anon;
DROP POLICY IF EXISTS admin_read_xbz_upload_mapping ON public.xbz_upload_mapping;
DROP POLICY IF EXISTS xbz_upload_mapping_auth_read ON public.xbz_upload_mapping;
CREATE POLICY xbz_upload_mapping_auth_read ON public.xbz_upload_mapping
  FOR SELECT TO authenticated USING (true);
COMMIT;
