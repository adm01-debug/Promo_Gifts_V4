-- 20261206190000_fn_novidades_pipeline.sql
--
-- PROBLEMA — a esteira de novidades (public.product_novelties) nao tem tela.
--   Medido no banco: 2.338 registros, 267 vigentes, 0 destaques vigentes
--   (os 4 unicos is_highlighted estao todos inativos, com expires_at em
--   ago/2026) e 25 vencendo nos proximos 7 dias.
--   A vitrine /novidades le products.is_new, nao a esteira. Nenhum arquivo de
--   src/ le product_novelties, vw_product_novelties_active, vw_novelty_health
--   nem escreve is_highlighted — e nenhum cron liga esse campo (os jobs de
--   novidade so mexem em is_active/expires_at). Resultado: a faixa de destaques
--   da home (public.vw_novelties_home_highlights) e permanentemente vazia.
--
-- BLOQUEIOS medidos como authenticated:
--   1) product_novelties so tem policy de SELECT com USING (is_active = true),
--      para anon e authenticated. As 2.071 linhas inativas (o historico) sao
--      invisiveis a uma tela de gestao.
--   2) ha GRANT UPDATE para authenticated, mas NENHUMA policy de UPDATE: um
--      update do front afetaria 0 linhas sem erro.
--   3) has_table_privilege('authenticated','vw_novelty_health','SELECT') = false.
--   4) get_novelties_stats() e SECURITY INVOKER e conta sem filtro, entao sob
--      RLS devolve total = 267 em vez de 2.338.
--
-- DECISAO — nenhuma policy, grant de tabela ou funcao existente e alterada
-- aqui. A tela passa por 4 funcoes novas SECURITY DEFINER com trava de papel
-- (public.is_admin_or_above) no corpo, o mesmo padrao de fn_ema_kpi_by_level e
-- fn_supplier_risk_breakdown. Assim o historico e a escrita ficam restritos a
-- admin sem afrouxar a RLS da tabela para todo authenticated.

-- 1) lista da esteira, com historico ----------------------------------------
CREATE OR REPLACE FUNCTION public.fn_novelties_pipeline_list(
  p_source     text DEFAULT NULL,
  p_supplier   text DEFAULT NULL,
  p_status     text DEFAULT 'vigentes',   -- vigentes | inativas | destaques | expirando | todas
  p_search     text DEFAULT NULL,
  p_limit      integer DEFAULT 50,
  p_offset     integer DEFAULT 0
)
 RETURNS TABLE(
   novelty_id uuid, product_id uuid, product_name text, product_sku text,
   supplier_code text, supplier_product_code text, source text,
   detected_at timestamptz, expires_at timestamptz, days_remaining integer,
   is_active boolean, is_highlighted boolean, notes text,
   primary_image_url text, sale_price numeric, stock_quantity integer,
   total_count bigint
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_status text    := COALESCE(NULLIF(TRIM(LOWER(p_status)), ''), 'vigentes');
  v_search text    := NULLIF(TRIM(COALESCE(p_search, '')), '');
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT n.id, n.product_id, p.name, p.sku,
           n.supplier_code, n.supplier_product_code, n.source,
           n.detected_at, n.expires_at,
           CASE WHEN n.expires_at IS NULL THEN NULL
                ELSE FLOOR(EXTRACT(EPOCH FROM (n.expires_at - now())) / 86400)::integer END,
           n.is_active, n.is_highlighted, n.notes,
           p.primary_image_url, p.sale_price, p.stock_quantity,
           COUNT(*) OVER () AS total_count
      FROM public.product_novelties n
      JOIN public.products p ON p.id = n.product_id
     WHERE (p_source   IS NULL OR n.source = p_source)
       AND (p_supplier IS NULL OR n.supplier_code = p_supplier)
       AND (
         v_status = 'todas'
         OR (v_status = 'vigentes'  AND n.is_active AND (n.expires_at IS NULL OR n.expires_at > now()))
         OR (v_status = 'inativas'  AND NOT n.is_active)
         OR (v_status = 'destaques' AND n.is_highlighted)
         OR (v_status = 'expirando' AND n.is_active AND n.expires_at IS NOT NULL
             AND n.expires_at > now() AND n.expires_at <= now() + INTERVAL '7 days')
       )
       AND (
         v_search IS NULL
         OR p.name ILIKE '%' || v_search || '%'
         OR p.sku  ILIKE '%' || v_search || '%'
         OR n.supplier_product_code ILIKE '%' || v_search || '%'
       )
     ORDER BY n.detected_at DESC, n.id ASC
     LIMIT v_limit OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

COMMENT ON FUNCTION public.fn_novelties_pipeline_list(text, text, text, text, integer, integer) IS
  'Esteira de novidades para a tela de gestao, historico incluido (a policy de SELECT de product_novelties so mostra is_active). Trava: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_novelties_pipeline_list(text, text, text, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_novelties_pipeline_list(text, text, text, text, integer, integer) TO authenticated;

-- 2) numeros reais (get_novelties_stats devolve o total filtrado pela RLS) ----
CREATE OR REPLACE FUNCTION public.fn_novelties_pipeline_stats()
 RETURNS TABLE(
   total bigint, vigentes bigint, destaques_vigentes bigint,
   destaques_qualquer bigint, expirando_7d bigint, inativas bigint,
   sem_imagem bigint, sem_preco bigint
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT COUNT(*)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND (n.expires_at IS NULL OR n.expires_at > now()))::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND n.is_highlighted)::bigint,
           COUNT(*) FILTER (WHERE n.is_highlighted)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND n.expires_at IS NOT NULL
                              AND n.expires_at > now()
                              AND n.expires_at <= now() + INTERVAL '7 days')::bigint,
           COUNT(*) FILTER (WHERE NOT n.is_active)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND p.primary_image_url IS NULL)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND COALESCE(p.sale_price, 0) = 0)::bigint
      FROM public.product_novelties n
      JOIN public.products p ON p.id = n.product_id;
END;
$function$;

COMMENT ON FUNCTION public.fn_novelties_pipeline_stats() IS
  'Contagens reais da esteira de novidades. get_novelties_stats e SECURITY INVOKER e devolve o total filtrado pela RLS (267 em vez de 2338). Trava: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_novelties_pipeline_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_novelties_pipeline_stats() TO authenticated;

-- 3) saude da esteira por fonte ----------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_novelty_health()
 RETURNS TABLE(
   frontend_badge_count bigint, db_pipeline_count bigint, diff bigint,
   total_raw bigint, stockout bigint, price_zero bigint, no_image bigint,
   por_source jsonb, anon_truncate bigint, auth_truncate bigint,
   checked_at timestamptz
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.frontend_badge_count, v.db_pipeline_count, v.diff, v.total_raw,
           v.stockout, v.price_zero, v.no_image, v.por_source,
           v.anon_truncate, v.auth_truncate, v.checked_at
      FROM public.vw_novelty_health v;
END;
$function$;

COMMENT ON FUNCTION public.fn_novelty_health() IS
  'Expoe public.vw_novelty_health (authenticated nao tem SELECT nela) a tela de gestao. Trava: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_novelty_health() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_novelty_health() TO authenticated;

-- 4) ultima deteccao por fonte: diz qual fornecedor parou de entregar --------
CREATE OR REPLACE FUNCTION public.fn_novelties_by_source()
 RETURNS TABLE(
   source text, total bigint, vigentes bigint,
   ultima_deteccao timestamptz, dias_sem_novidade integer
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT COALESCE(n.source, 'sem fonte')::text,
           COUNT(*)::bigint,
           COUNT(*) FILTER (WHERE n.is_active)::bigint,
           MAX(n.detected_at),
           FLOOR(EXTRACT(EPOCH FROM (now() - MAX(n.detected_at))) / 86400)::integer
      FROM public.product_novelties n
     GROUP BY COALESCE(n.source, 'sem fonte')
     ORDER BY MAX(n.detected_at) DESC NULLS LAST;
END;
$function$;

COMMENT ON FUNCTION public.fn_novelties_by_source() IS
  'Ultima novidade detectada por fonte: mostra qual esteira de fornecedor parou. Trava: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_novelties_by_source() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_novelties_by_source() TO authenticated;

-- 5) curadoria: ligar/desligar destaque e vigencia ---------------------------
-- product_novelties tem GRANT UPDATE para authenticated mas nenhuma policy de
-- UPDATE, logo o front gravaria 0 linhas sem erro. A escrita passa por aqui.
-- ATENCAO: o gatilho trg_pn_sync_products espelha is_active em
-- products.is_new / novelty_detected_at / novelty_expires_at, portanto desligar
-- aqui tira o produto da vitrine /novidades na hora.
CREATE OR REPLACE FUNCTION public.fn_novelty_set_flags(
  p_novelty_id     uuid,
  p_is_highlighted boolean DEFAULT NULL,
  p_is_active      boolean DEFAULT NULL,
  p_notes          text    DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_row public.product_novelties;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  IF p_is_highlighted IS NULL AND p_is_active IS NULL AND p_notes IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'nada a alterar');
  END IF;

  BEGIN
    UPDATE public.product_novelties n
       SET is_highlighted = COALESCE(p_is_highlighted, n.is_highlighted),
           is_active      = COALESCE(p_is_active, n.is_active),
           notes          = COALESCE(p_notes, n.notes)
     WHERE n.id = p_novelty_id
    RETURNING n.* INTO v_row;
  EXCEPTION WHEN unique_violation THEN
    -- uq_pn_product_one_active: ja existe outro registro ativo do mesmo produto
    RETURN jsonb_build_object(
      'success', false,
      'error', 'este produto já tem outra novidade ativa; desligue a outra antes de reativar esta'
    );
  END;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'novidade não encontrada');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'novelty_id', v_row.id,
    'is_highlighted', v_row.is_highlighted,
    'is_active', v_row.is_active
  );
END;
$function$;

COMMENT ON FUNCTION public.fn_novelty_set_flags(uuid, boolean, boolean, text) IS
  'Curadoria da esteira: liga/desliga destaque e vigencia de uma novidade. Unica via de escrita (a tabela nao tem policy de UPDATE). O gatilho trg_pn_sync_products espelha is_active em products.is_new. Trava: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_novelty_set_flags(uuid, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_novelty_set_flags(uuid, boolean, boolean, text) TO authenticated;

-- 6) anon nao executa nenhuma delas ------------------------------------------
-- O schema public tem default ACL de supabase_admin com `anon=X` para funcao
-- nova (pg_default_acl), e `REVOKE ... FROM PUBLIC` NAO remove grant nominal
-- de role — foi exatamente o P1 da 20261204150000, corrigido pela
-- 20261205013000 e apontado pelo gate scripts/check-secdef-anon-drift.mjs.
-- Estas sao SECURITY DEFINER (rodam como postgres), logo o revoke e explicito.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_novelties_pipeline_list(text, text, text, text, integer, integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_novelties_pipeline_stats() FROM anon;
    REVOKE ALL ON FUNCTION public.fn_novelty_health() FROM anon;
    REVOKE ALL ON FUNCTION public.fn_novelties_by_source() FROM anon;
    REVOKE ALL ON FUNCTION public.fn_novelty_set_flags(uuid, boolean, boolean, text) FROM anon;
  END IF;
END$$;
