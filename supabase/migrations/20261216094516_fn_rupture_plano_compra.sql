-- 20261216094516_fn_rupture_plano_compra.sql
--
-- PROBLEMA — o plano de compra existe no banco e nao aparece em tela nenhuma.
--   public.vw_rupture_gap_purchase soma, por fornecedor x nivel de alerta,
--   quantas unidades faltam e quanto isso custa (gap_unidades * cost_price).
--   Medido hoje: R$ 14,79 mi em CRITICO na XBZ Brindes e R$ 4,81 mi em CRITICO
--   na So Marcas. A tela /estoque mostra item a item (RupturePanelEma), mas
--   nunca o total por fornecedor.
--   public.vw_rupture_confidence_audit diz quanto desse numero tem sinal de
--   demanda confiavel. Nenhuma das duas e consumida por src/ (grep = 0 hits).
--
-- BLOQUEIO — as duas views sao security_invoker = true e leem
--   public.mv_stock_rupture_alert, onde authenticated NAO tem SELECT:
--     set local role authenticated; select count(*) from vw_rupture_gap_purchase;
--     ERROR 42501: permission denied for materialized view mv_stock_rupture_alert
--   O REVOKE na matview foi deliberado (migrations 20260716000029 e
--   20261013171045) e nao e revertido aqui. A saida e a mesma que o projeto ja
--   usa em public.fn_ema_kpi_by_level e public.fn_supplier_risk_breakdown:
--   wrapper SECURITY DEFINER com guard public.is_admin() no corpo.
--
-- Esta migration cria apenas as 2 funcoes de leitura. Nenhuma tabela, coluna,
-- indice, policy ou grant de matview e alterado. O drill-down por nivel usa
-- public.fn_rupture_by_level(text,int,int,bool), que ja existe.

CREATE OR REPLACE FUNCTION public.fn_rupture_gap_purchase()
 RETURNS TABLE(
   supplier_id uuid,
   supplier_name text,
   nivel_alerta text,
   total_skus bigint,
   total_gap_unidades bigint,
   valor_compra_estimado_r numeric,
   pior_cobertura_dias numeric,
   maior_ema_diaria numeric,
   skus_com_anomalia bigint,
   avg_score numeric,
   max_score numeric
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'acesso negado: funcao analitica requer papel admin'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.supplier_id, v.supplier_name::text, v.nivel_alerta::text,
           v.total_skus, v.total_gap_unidades, v.valor_compra_estimado_r,
           v.pior_cobertura_dias, v.maior_ema_diaria, v.skus_com_anomalia,
           v.avg_score, v.max_score
      FROM public.vw_rupture_gap_purchase v;
END;
$function$;

COMMENT ON FUNCTION public.fn_rupture_gap_purchase() IS
  'Plano de compra por fornecedor x nivel (public.vw_rupture_gap_purchase). Wrapper SECURITY DEFINER porque a view le mv_stock_rupture_alert, sem SELECT para authenticated. Guard: is_admin().';
REVOKE ALL ON FUNCTION public.fn_rupture_gap_purchase() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_rupture_gap_purchase() TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_rupture_confidence_audit()
 RETURNS TABLE(
   supplier_name text,
   nivel_alerta text,
   confidence_level text,
   total_vss bigint,
   insuficiente bigint,
   baixa bigint,
   media bigint,
   alta bigint,
   pct_confianca_alta_media numeric
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'acesso negado: funcao analitica requer papel admin'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.supplier_name::text, v.nivel_alerta::text, v.confidence_level::text,
           v.total_vss, v.insuficiente, v.baixa, v.media, v.alta,
           v.pct_confianca_alta_media
      FROM public.vw_rupture_confidence_audit v;
END;
$function$;

COMMENT ON FUNCTION public.fn_rupture_confidence_audit() IS
  'Qualidade do sinal de demanda por fornecedor x nivel (public.vw_rupture_confidence_audit). Wrapper SECURITY DEFINER; guard: is_admin().';
REVOKE ALL ON FUNCTION public.fn_rupture_confidence_audit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_rupture_confidence_audit() TO authenticated;

-- anon nao executa nenhuma delas ---------------------------------------------
-- O schema public tem default ACL de supabase_admin com `anon=X` para funcao
-- nova (pg_default_acl), e `REVOKE ... FROM PUBLIC` NAO remove grant nominal
-- de role — foi exatamente o P1 da 20261204150000, corrigido pela
-- 20261205013000 e apontado pelo gate scripts/check-secdef-anon-drift.mjs.
-- Estas sao SECURITY DEFINER (rodam como postgres), logo o revoke e explicito.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_rupture_gap_purchase() FROM anon;
    REVOKE ALL ON FUNCTION public.fn_rupture_confidence_audit() FROM anon;
  END IF;
END$$;
