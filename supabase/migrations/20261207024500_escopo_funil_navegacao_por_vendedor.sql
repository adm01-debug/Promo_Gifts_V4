-- Rollback: supabase/rollbacks/20261207024500_rollback.sql
--
-- fn_get_conversion_funnel e fn_get_navigation_patterns sao SECURITY DEFINER e
-- so checavam permissao quando recebiam p_user_id. Chamadas sem argumento --
-- o padrao, porque os dois parametros tem DEFAULT -- caiam no ramo
-- "p_user_id IS NULL" e somavam os dados de todos os usuarios, para qualquer
-- caller com role authenticated.
--
-- Correcao: sem p_user_id, quem nao e gestor passa a ser escopado no proprio
-- auth.uid(). Gestor e admin continuam vendo o agregado da equipe.
--
-- No funil havia um segundo vazamento: as duas contagens em search_analytics
-- nao filtravam por vendedor nem quando p_user_id vinha preenchido, entao o
-- vendedor via o total de buscas da empresa na etapa 1. Passam a usar
-- search_analytics.seller_id (coluna presente e preenchida nas 358 linhas).
--
-- Resto do corpo das duas funcoes fica identico ao que esta em producao.

CREATE OR REPLACE FUNCTION public.fn_get_conversion_funnel(p_user_id uuid DEFAULT NULL::uuid, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_since          timestamptz;
  v_since_prev     timestamptz;
  v_buscas         bigint := 0;
  v_views          bigint := 0;
  v_prods_vistos   bigint := 0;
  v_orcamentos     bigint := 0;
  v_pedidos        bigint := 0;
  -- Período anterior
  v_buscas_prev    bigint := 0;
  v_views_prev     bigint := 0;
  v_orcamentos_prev bigint := 0;
BEGIN
  -- Sem p_user_id, quem não é gestor fica no próprio escopo em vez de somar a equipe.
  IF p_user_id IS NULL AND NOT is_manager_or_admin() THEN
    p_user_id := auth.uid();
  END IF;

  -- Validação de acesso: igual à fn_generate_trends_insights
  IF p_user_id IS NOT NULL
     AND p_user_id != auth.uid()
     AND NOT is_manager_or_admin()
  THEN
    RETURN jsonb_build_object('error','Acesso negado');
  END IF;

  p_days      := GREATEST(1, LEAST(COALESCE(p_days, 30), 999));
  v_since     := NOW() - (p_days || ' days')::interval;
  v_since_prev:= NOW() - (p_days * 2 || ' days')::interval;

  -- Etapa 1: Buscas (excluindo sentinels -1)
  SELECT COUNT(*)::bigint INTO v_buscas
  FROM search_analytics
  WHERE created_at >= v_since AND results_count != -1
    AND (p_user_id IS NULL OR seller_id = p_user_id);

  SELECT COUNT(*)::bigint INTO v_buscas_prev
  FROM search_analytics
  WHERE created_at >= v_since_prev AND created_at < v_since AND results_count != -1
    AND (p_user_id IS NULL OR seller_id = p_user_id);

  -- Etapa 2: Visualizações de produto
  SELECT COUNT(*)::bigint, COUNT(DISTINCT product_id)::bigint
  INTO v_views, v_prods_vistos
  FROM product_views
  WHERE created_at >= v_since
    AND (p_user_id IS NULL OR seller_id = p_user_id);

  SELECT COUNT(*)::bigint INTO v_views_prev
  FROM product_views
  WHERE created_at >= v_since_prev AND created_at < v_since
    AND (p_user_id IS NULL OR seller_id = p_user_id);

  -- Etapa 3: Orçamentos criados no período
  SELECT COUNT(DISTINCT q.id)::bigint INTO v_orcamentos
  FROM quotes q
  WHERE q.created_at >= v_since
    AND (p_user_id IS NULL OR q.created_by = p_user_id OR q.assigned_to = p_user_id);

  SELECT COUNT(DISTINCT q.id)::bigint INTO v_orcamentos_prev
  FROM quotes q
  WHERE q.created_at >= v_since_prev AND q.created_at < v_since
    AND (p_user_id IS NULL OR q.created_by = p_user_id OR q.assigned_to = p_user_id);

  -- Etapa 4: Pedidos
  SELECT COUNT(*)::bigint INTO v_pedidos
  FROM orders
  WHERE created_at >= v_since
    AND (p_user_id IS NULL OR created_by = p_user_id);

  RETURN jsonb_build_object(
    'period_days', p_days,
    'generated_at', NOW(),
    'funnel', jsonb_build_array(
      jsonb_build_object(
        'step', 1, 'label', 'Buscas',
        'value', v_buscas,
        'prev_value', v_buscas_prev,
        'growth_pct', CASE WHEN v_buscas_prev=0 THEN NULL
          ELSE ROUND(100.0*(v_buscas-v_buscas_prev)::numeric/v_buscas_prev,1) END,
        'conversion_from_prev', NULL
      ),
      jsonb_build_object(
        'step', 2, 'label', 'Visualizações',
        'value', v_views,
        'prev_value', v_views_prev,
        'growth_pct', CASE WHEN v_views_prev=0 THEN NULL
          ELSE ROUND(100.0*(v_views-v_views_prev)::numeric/v_views_prev,1) END,
        -- Taxa de conversão: views por busca (views/buscas × 100)
        'conversion_from_prev', CASE WHEN v_buscas=0 THEN NULL
          ELSE ROUND(100.0*v_views/v_buscas,1) END,
        'unique_products', v_prods_vistos
      ),
      jsonb_build_object(
        'step', 3, 'label', 'Orçamentos',
        'value', v_orcamentos,
        'prev_value', v_orcamentos_prev,
        'growth_pct', CASE WHEN v_orcamentos_prev=0 THEN NULL
          ELSE ROUND(100.0*(v_orcamentos-v_orcamentos_prev)::numeric/v_orcamentos_prev,1) END,
        'conversion_from_prev', CASE WHEN v_prods_vistos=0 THEN NULL
          ELSE ROUND(100.0*v_orcamentos/v_prods_vistos,1) END
      ),
      jsonb_build_object(
        'step', 4, 'label', 'Pedidos',
        'value', v_pedidos,
        'prev_value', NULL,
        'growth_pct', NULL,
        'conversion_from_prev', CASE WHEN v_orcamentos=0 THEN NULL
          ELSE ROUND(100.0*v_pedidos/v_orcamentos,1) END
      )
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('error', SQLERRM, 'funnel', '[]'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_get_navigation_patterns(p_user_id uuid DEFAULT NULL::uuid, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_since   timestamptz;
  v_result  jsonb;
BEGIN
  -- Sem p_user_id, quem não é gestor fica no próprio escopo em vez de somar a equipe.
  IF p_user_id IS NULL AND NOT is_manager_or_admin() THEN
    p_user_id := auth.uid();
  END IF;

  IF p_user_id IS NOT NULL
     AND p_user_id != auth.uid()
     AND NOT is_manager_or_admin()
  THEN
    RETURN jsonb_build_object('error','Acesso negado');
  END IF;

  p_days  := GREATEST(1, LEAST(COALESCE(p_days, 30), 999));
  v_since := NOW() - (p_days || ' days')::interval;

  WITH nav_events AS (
    SELECT
      event_type,
      event_data->>'source_path'      AS source_path,
      event_data->>'destination_path' AS destination_path,
      event_data->>'button_name'      AS button_name,
      created_at
    FROM public.navigation_analytics
    WHERE created_at >= v_since
      AND (p_user_id IS NULL OR user_id = p_user_id)
  ),
  -- Páginas de origem mais comuns
  top_sources AS (
    SELECT source_path, COUNT(*) AS hits
    FROM nav_events
    WHERE source_path IS NOT NULL
    GROUP BY source_path
    ORDER BY hits DESC
    LIMIT 10
  ),
  -- Botões mais clicados
  top_buttons AS (
    SELECT button_name, COUNT(*) AS hits
    FROM nav_events
    WHERE button_name IS NOT NULL
    GROUP BY button_name
    ORDER BY hits DESC
    LIMIT 10
  ),
  -- Saídas de páginas de produto (product bounce)
  product_bounces AS (
    SELECT
      COUNT(*) FILTER (WHERE source_path LIKE '/produto/%') AS saidas_de_produto,
      COUNT(*) FILTER (WHERE source_path LIKE '/produto/%'
                         AND destination_path = '/') AS retorno_para_home,
      COUNT(*) FILTER (WHERE source_path = '/orcamentos/novo') AS saidas_de_orcamento
    FROM nav_events
  )
  SELECT jsonb_build_object(
    'period_days',   p_days,
    'generated_at',  NOW(),
    'total_events',  (SELECT COUNT(*) FROM nav_events),
    'top_sources',   (SELECT jsonb_agg(jsonb_build_object('path', source_path, 'hits', hits) ORDER BY hits DESC) FROM top_sources),
    'top_buttons',   (SELECT jsonb_agg(jsonb_build_object('button', button_name, 'hits', hits) ORDER BY hits DESC) FROM top_buttons),
    'product_navigation', jsonb_build_object(
      'exits_from_product_pages',  (SELECT saidas_de_produto FROM product_bounces),
      'returned_to_home',          (SELECT retorno_para_home FROM product_bounces),
      'exits_from_quote_creation', (SELECT saidas_de_orcamento FROM product_bounces)
    )
  ) INTO v_result;

  RETURN v_result;

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('error', SQLERRM);
END;
$function$;

-- Hardening (gate check-security-definer-hardening): anon nunca executa estas funcoes.
-- CREATE OR REPLACE preserva a ACL atual (anon ja nao tem EXECUTE); o REVOKE explicito e idempotente.
REVOKE EXECUTE ON FUNCTION public.fn_get_conversion_funnel(uuid, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.fn_get_navigation_patterns(uuid, integer) FROM anon;

-- Conferencia pos-aplicacao: as duas funcoes seguem SECURITY DEFINER, com
-- search_path fixo (public, pg_temp), sem EXECUTE para anon, e com o novo escopo no corpo.
DO $$
DECLARE
  v_falta text := '';
BEGIN
  FOR v_falta IN
    SELECT p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('fn_get_conversion_funnel','fn_get_navigation_patterns')
      AND (
        NOT p.prosecdef
        OR p.proconfig IS NULL
        OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=public%')
        OR p.prosrc NOT LIKE '%IF p_user_id IS NULL AND NOT is_manager_or_admin()%'
        OR has_function_privilege('anon', p.oid, 'EXECUTE')
      )
  LOOP
    RAISE EXCEPTION 'funcao % nao ficou no estado esperado apos a migration', v_falta;
  END LOOP;

  IF (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname='public'
        AND p.proname IN ('fn_get_conversion_funnel','fn_get_navigation_patterns')) <> 2 THEN
    RAISE EXCEPTION 'esperava 2 funcoes apos a migration';
  END IF;
END $$;
