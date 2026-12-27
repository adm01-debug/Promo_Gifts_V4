-- Migration: 20270102130000_estoque_asia_prata_vinculo_por_variante
-- Rollback: supabase/rollbacks/20270102130000_rollback.sql
--
-- CAUSA (producao, 25/12/2026, so leitura): fn_asia_stock_fast_sync so acha a linha da Prata por raw_id, mas o
--   estoque chega numa linha do Bronze (api_rest) e a Prata aponta para outra (a do catalogo). Das 1.113 linhas
--   do Bronze com estoque, 41 casam por raw_id e 1.113 pela variante. A Prata parou em 23/12 e a promocao
--   Prata -> Ouro pode regravar estoque velho no catalogo.
--
-- CORRECAO: sem vinculo por raw_id, casa a Prata pela variante (uma linha de Prata por variante na Asia).
-- Nao muda assinatura, grants, search_path nem cron. Dados so mudam na proxima rodada da propria rotina.

DO $mig$
DECLARE
  v_oid constant regprocedure := 'public.fn_asia_stock_fast_sync(jsonb)'::regprocedure;
  v_ancora constant text := E'   WHERE x.sku = f.sku;\n';
  v_bloco constant text := $b$
  -- Prata ligada a outra linha do Bronze (a do catalogo): casa pela variante ja resolvida.
  UPDATE _asia_fs f
     SET ppv_id = x.id
    FROM (SELECT DISTINCT ON (ppv.variant_id) ppv.variant_id, ppv.id
            FROM public.produtos_padronizacao_variantes ppv
           WHERE ppv.supplier_id = v_asia
             AND ppv.variant_id IN (SELECT variant_id FROM _asia_fs WHERE ppv_id IS NULL AND variant_id IS NOT NULL)
           ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id) x
   WHERE x.variant_id = f.variant_id AND f.ppv_id IS NULL;
$b$;
  v_def text;
  v_md5 text;
BEGIN
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> 'e71c743953b6852db899d6111508d2ad' THEN
    RAISE EXCEPTION 'deriva: fn_asia_stock_fast_sync(jsonb) vivo tem md5(prosrc) % (esperado e71c743953b6852db899d6111508d2ad)', v_md5;
  END IF;
  v_def := pg_get_functiondef(v_oid);
  IF length(v_def) - length(replace(v_def, v_ancora, '')) <> length(v_ancora) THEN
    RAISE EXCEPTION 'ancora nao encontrada exatamente uma vez';
  END IF;
  EXECUTE replace(v_def, v_ancora, v_ancora || v_bloco);
END
$mig$;
