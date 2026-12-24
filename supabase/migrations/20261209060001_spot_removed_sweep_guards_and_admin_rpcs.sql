-- Migration: 20261209060001_spot_removed_sweep_guards_and_admin_rpcs
-- Liga fn_mark_removed_from_spot (órfã, P1) ao fluxo "Removidos da SPOT" de /admin/descontinuados:
-- varredura que marca a variante SPOT/Stricker que sumiu da API, para não orçar produto descontinuado.
--
-- Rollback: supabase/rollbacks/20261209060001_rollback.sql
-- (recria a fn_mark_removed_from_spot(text[]) original e remove as 3 RPCs admin; nenhum dado é tocado.)
--
-- Causa: a função nunca teve chamador (nem cron, edge ou tela) e, do jeito que estava, era perigosa:
--   * `supplier_sku != ALL(p_current_skus)` com array vazio/parcial marcava TODO o catálogo SPOT
--     como removido (3.665 variantes) — uma lista truncada da API já bastava;
--   * SECURITY INVOKER com EXECUTE para anon/authenticated (só a RLS de UPDATE segurava).
-- Estado em 2026-12-09: removed_from_api=true em 0 linhas; last_synced_at de todas as 3.665 variantes
-- SPOT = 2026-12-06 (sync parada) — por isso a guarda de cobertura abaixo é essencial: com a sync
-- parada a varredura ABORTA em vez de marcar tudo.
--
-- Solução:
--   1. fn_mark_removed_from_spot(p_current_skus, p_dry_run DEFAULT true, p_min_coverage DEFAULT 0.80):
--      aborta sem alterar nada se a lista for nula/vazia ou cobrir menos de p_min_coverage (0,5..1) das
--      variantes SPOT ativas já conhecidas; dry-run só conta e amostra; desfaz a marca quando o SKU
--      reaparece; grava resultado real em product_sync_logs; EXECUTE só service_role.
--   2. fn_admin_spot_removed_sweep(p_dry_run, p_window_hours): wrapper SECURITY DEFINER com guarda
--      is_admin_or_above(auth.uid()); "SKUs vistos" = variantes SPOT com last_synced_at dentro da janela
--      (a sync toca todas as linhas a cada rodada), reaproveitando o que o cron spot-stock-* já grava.
--   3. fn_admin_spot_removed_list / fn_admin_spot_removed_revert: lista e reversão para a tela.
-- Não cria cron: a aplicação real é decisão humana na tela (dry-run primeiro).

-- 1) Função núcleo (assinatura nova: o DROP é seguro, a antiga não tem nenhum chamador).
DROP FUNCTION IF EXISTS public.fn_mark_removed_from_spot(text[]);

CREATE OR REPLACE FUNCTION public.fn_mark_removed_from_spot(
  p_current_skus text[],
  p_dry_run boolean DEFAULT true,
  p_min_coverage numeric DEFAULT 0.80
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_supplier_id uuid;
  v_skus text[];
  v_min numeric := LEAST(GREATEST(COALESCE(p_min_coverage, 0.80), 0.5), 1);
  v_known integer;
  v_seen integer;
  v_coverage numeric;
  v_to_remove integer;
  v_to_restore integer;
  v_sample text[];
  v_result jsonb;
  v_applied_remove integer := 0;
  v_applied_restore integer := 0;
BEGIN
  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  IF v_supplier_id IS NULL THEN
    RETURN jsonb_build_object('aborted', true, 'reason', 'fornecedor_nao_encontrado', 'dry_run', p_dry_run);
  END IF;

  SELECT array_agg(DISTINCT btrim(s))
    INTO v_skus
    FROM unnest(COALESCE(p_current_skus, ARRAY[]::text[])) AS s
   WHERE s IS NOT NULL AND btrim(s) <> '';

  IF v_skus IS NULL OR cardinality(v_skus) = 0 THEN
    v_result := jsonb_build_object('aborted', true, 'reason', 'lista_vazia', 'dry_run', p_dry_run,
                                   'known_active', 0, 'seen', 0, 'coverage', 0,
                                   'to_remove', 0, 'to_restore', 0, 'applied_remove', 0, 'applied_restore', 0);
  ELSE
    SELECT count(*), count(*) FILTER (WHERE supplier_sku = ANY (v_skus))
      INTO v_known, v_seen
      FROM public.variant_supplier_sources
     WHERE supplier_id = v_supplier_id
       AND supplier_sku IS NOT NULL
       AND COALESCE(removed_from_api, false) = false;

    v_coverage := CASE WHEN v_known > 0 THEN round(v_seen::numeric / v_known, 4) ELSE 0 END;

    SELECT count(*) INTO v_to_remove
      FROM public.variant_supplier_sources
     WHERE supplier_id = v_supplier_id
       AND supplier_sku IS NOT NULL
       AND COALESCE(removed_from_api, false) = false
       AND supplier_sku <> ALL (v_skus);

    SELECT count(*) INTO v_to_restore
      FROM public.variant_supplier_sources
     WHERE supplier_id = v_supplier_id
       AND removed_from_api = true
       AND supplier_sku = ANY (v_skus);

    SELECT array_agg(supplier_sku ORDER BY supplier_sku) INTO v_sample
      FROM (
        SELECT supplier_sku
          FROM public.variant_supplier_sources
         WHERE supplier_id = v_supplier_id
           AND supplier_sku IS NOT NULL
           AND COALESCE(removed_from_api, false) = false
           AND supplier_sku <> ALL (v_skus)
         ORDER BY supplier_sku
         LIMIT 50
      ) q;

    v_result := jsonb_build_object(
      'aborted', false, 'reason', NULL, 'dry_run', p_dry_run,
      'known_active', v_known, 'seen', v_seen, 'coverage', v_coverage, 'min_coverage', v_min,
      'to_remove', v_to_remove, 'to_restore', v_to_restore,
      'sample_remove', to_jsonb(COALESCE(v_sample, ARRAY[]::text[])),
      'applied_remove', 0, 'applied_restore', 0
    );

    IF v_known = 0 OR v_coverage < v_min THEN
      v_result := v_result || jsonb_build_object('aborted', true, 'reason', 'cobertura_insuficiente');
    ELSIF NOT p_dry_run THEN
      UPDATE public.variant_supplier_sources
         SET removed_from_api = true,
             removed_at = now(),
             sync_status = 'removed',
             updated_at = now()
       WHERE supplier_id = v_supplier_id
         AND supplier_sku IS NOT NULL
         AND COALESCE(removed_from_api, false) = false
         AND supplier_sku <> ALL (v_skus);
      GET DIAGNOSTICS v_applied_remove = ROW_COUNT;

      UPDATE public.variant_supplier_sources
         SET removed_from_api = false,
             removed_at = NULL,
             sync_status = 'synced',
             updated_at = now()
       WHERE supplier_id = v_supplier_id
         AND removed_from_api = true
         AND supplier_sku = ANY (v_skus);
      GET DIAGNOSTICS v_applied_restore = ROW_COUNT;

      v_result := v_result || jsonb_build_object(
        'applied_remove', v_applied_remove, 'applied_restore', v_applied_restore
      );
    END IF;
  END IF;

  -- Só execuções reais (inclusive as abortadas) ficam no log de sync.
  IF NOT p_dry_run THEN
    INSERT INTO public.product_sync_logs
      (source, status, records_processed, records_updated, payload, error_message, triggered_by, completed_at)
    VALUES (
      'spot_removed_sweep',
      CASE WHEN (v_result->>'aborted')::boolean THEN 'aborted' ELSE 'success' END,
      COALESCE((v_result->>'seen')::integer, 0),
      v_applied_remove + v_applied_restore,
      v_result,
      v_result->>'reason',
      (SELECT auth.uid()),
      now()
    );
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.fn_mark_removed_from_spot(text[], boolean, numeric) IS
  'Varredura de SKUs SPOT/Stricker que sumiram da API (removed_from_api/sync_status=removed). '
  'Aborta sem alterar nada com lista vazia ou cobertura < p_min_coverage (padrão 80%) das variantes ativas; '
  'p_dry_run=true (padrão) só conta e amostra; SKU que reaparece volta a ativo. Só service_role; a tela usa '
  'fn_admin_spot_removed_sweep.';

REVOKE EXECUTE ON FUNCTION public.fn_mark_removed_from_spot(text[], boolean, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_mark_removed_from_spot(text[], boolean, numeric) TO service_role;

-- 2) Wrapper da tela: admin ou superior; a lista de SKUs vistos vem da própria sync.
CREATE OR REPLACE FUNCTION public.fn_admin_spot_removed_sweep(
  p_dry_run boolean DEFAULT true,
  p_window_hours integer DEFAULT 72
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_hours integer := LEAST(GREATEST(COALESCE(p_window_hours, 72), 6), 720);
  v_supplier_id uuid;
  v_skus text[];
  v_last_sync timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel admin ou superior' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  SELECT max(last_synced_at) INTO v_last_sync
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id;

  SELECT array_agg(supplier_sku)
    INTO v_skus
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id
     AND supplier_sku IS NOT NULL
     AND last_synced_at >= now() - make_interval(hours => v_hours);

  RETURN public.fn_mark_removed_from_spot(v_skus, COALESCE(p_dry_run, true))
         || jsonb_build_object('window_hours', v_hours, 'last_synced_at', v_last_sync);
END;
$$;

COMMENT ON FUNCTION public.fn_admin_spot_removed_sweep(boolean, integer) IS
  'Tela /admin/descontinuados (Removidos da SPOT): simula (p_dry_run=true, padrão) ou aplica a varredura '
  'de variantes SPOT. SKUs vistos = last_synced_at dentro de p_window_hours (6..720, padrão 72). Com a '
  'sync parada a cobertura cai e a função ABORTA. Só admin ou superior (42501 para os demais).';

REVOKE EXECUTE ON FUNCTION public.fn_admin_spot_removed_sweep(boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_spot_removed_sweep(boolean, integer) TO authenticated;

-- 3) Lista das variantes SPOT marcadas como removidas (com produto e SKU do catálogo).
CREATE OR REPLACE FUNCTION public.fn_admin_spot_removed_list(p_limit integer DEFAULT 200)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 200), 1), 1000);
  v_supplier_id uuid;
  v_total integer;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel admin ou superior' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  SELECT count(*) INTO v_total
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id AND removed_from_api = true;

  RETURN jsonb_build_object(
    'total', v_total,
    'items', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object(
                 'id', x.id,
                 'supplier_sku', x.supplier_sku,
                 'removed_at', x.removed_at,
                 'last_synced_at', x.last_synced_at,
                 'variant_sku', pv.sku,
                 'product_id', p.id,
                 'product_name', p.name
               )
               ORDER BY x.removed_at DESC NULLS LAST, x.supplier_sku
             )
        FROM (
          SELECT id, supplier_sku, removed_at, last_synced_at, variant_id
            FROM public.variant_supplier_sources
           WHERE supplier_id = v_supplier_id AND removed_from_api = true
           ORDER BY removed_at DESC NULLS LAST, supplier_sku
           LIMIT v_limit
        ) x
        LEFT JOIN public.product_variants pv ON pv.id = x.variant_id
        LEFT JOIN public.products p ON p.id = pv.product_id
    ), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.fn_admin_spot_removed_list(integer) IS
  'Variantes SPOT/Stricker marcadas removed_from_api=true, com produto e SKU do catálogo, para '
  '/admin/descontinuados. Só admin ou superior (42501 para os demais).';

REVOKE EXECUTE ON FUNCTION public.fn_admin_spot_removed_list(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_spot_removed_list(integer) TO authenticated;

-- 4) Reversão manual de itens marcados por engano (só variantes SPOT hoje removidas).
CREATE OR REPLACE FUNCTION public.fn_admin_spot_removed_revert(p_source_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_supplier_id uuid;
  v_count integer;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel admin ou superior' USING ERRCODE = '42501';
  END IF;

  IF p_source_ids IS NULL OR cardinality(p_source_ids) = 0 THEN
    RETURN 0;
  END IF;

  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  UPDATE public.variant_supplier_sources
     SET removed_from_api = false,
         removed_at = NULL,
         sync_status = 'synced',
         updated_at = now()
   WHERE supplier_id = v_supplier_id
     AND removed_from_api = true
     AND id = ANY (p_source_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.product_sync_logs
    (source, status, records_processed, records_updated, payload, triggered_by, completed_at)
  VALUES (
    'spot_removed_revert', 'success', cardinality(p_source_ids), v_count,
    jsonb_build_object('source_ids', to_jsonb(p_source_ids)), v_uid, now()
  );

  RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.fn_admin_spot_removed_revert(uuid[]) IS
  'Desfaz a marca removed_from_api de variantes SPOT/Stricker (por id de variant_supplier_sources). '
  'Registra em product_sync_logs. Só admin ou superior (42501 para os demais).';

REVOKE EXECUTE ON FUNCTION public.fn_admin_spot_removed_revert(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_spot_removed_revert(uuid[]) TO authenticated;
