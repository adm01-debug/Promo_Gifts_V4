-- Rollback: 20261220160000_medallion_1_2_lock_e_limite_promote_supplier_process_pending
-- Devolve fn_promote_supplier(uuid,integer) e process_pending_batches() aos corpos vivos de 10/12/2026
-- (md5 e5ce680895d67048a3680a0d3615cc9e e eda63777949bbd25efe7e0273e587e2c). Remove o lock 9260012, volta o limite NULL e tira o statement_timeout da definição.
-- Nenhum dado é tocado; dono e ACL preservados (CREATE OR REPLACE) e conferidos no fim.
-- Efeito: a promoção volta a poder rodar em paralelo e sem limite (estado anterior).

DO $guard$
DECLARE
  v_p text; v_q text;
BEGIN
  SELECT md5(pg_get_functiondef('public.fn_promote_supplier(uuid,integer)'::regprocedure)) INTO v_p;
  SELECT md5(pg_get_functiondef('public.process_pending_batches()'::regprocedure)) INTO v_q;
  IF v_p NOT IN ('c15b277a112dfce2c4dfba8525a96894', 'e5ce680895d67048a3680a0d3615cc9e') THEN
    RAISE EXCEPTION 'deriva: fn_promote_supplier tem md5 %, esperado c15b277a112dfce2c4dfba8525a96894 (vivo de 10/12/2026) ou e5ce680895d67048a3680a0d3615cc9e (pós-migration 1.2). Reler pg_get_functiondef e refazer a migration.', v_p;
  END IF;
  IF v_q NOT IN ('3d339f5e8a4b60090498f1edfce68885', 'eda63777949bbd25efe7e0273e587e2c') THEN
    RAISE EXCEPTION 'deriva: process_pending_batches tem md5 %, esperado 3d339f5e8a4b60090498f1edfce68885 (vivo de 10/12/2026) ou eda63777949bbd25efe7e0273e587e2c (pós-migration 1.2). Reler pg_get_functiondef e refazer a migration.', v_q;
  END IF;
END
$guard$;

-- ACL e dono: CREATE OR REPLACE preserva os dois; captura antes para provar no fim.
DROP TABLE IF EXISTS pg_temp._acl_antes;
CREATE TEMP TABLE _acl_antes AS
SELECT p.oid::regprocedure::text AS fn, pg_get_userbyid(p.proowner) AS dono, p.proacl::text AS acl
FROM pg_proc p
WHERE p.oid IN ('public.fn_promote_supplier(uuid,integer)'::regprocedure, 'public.process_pending_batches()'::regprocedure);

CREATE OR REPLACE FUNCTION public.fn_promote_supplier(p_supplier_id uuid, p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_par RECORD;
  v_prom jsonb; v_vres jsonb;
  v_pais int := 0; v_novos int := 0; v_var int := 0; v_erros int := 0;
  v_orfas int := 0;
  v_t0 timestamptz := clock_timestamp();
  v_err_amostra jsonb := '[]'::jsonb;
  v_created boolean; v_vcount int;
BEGIN
  PERFORM set_config('app.write_source','pipeline', true);

  FOR v_par IN
    SELECT id, supplier_reference
    FROM public.produtos_padronizacao
    WHERE supplier_id = p_supplier_id AND status = 'standardized'
    ORDER BY supplier_reference
    LIMIT p_limit
  LOOP
    BEGIN
      v_prom := public.fn_promote_padronizacao(v_par.id);
      IF NOT COALESCE((v_prom->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'pai_falhou:%', COALESCE(v_prom->>'error','desconhecido');
      END IF;
      v_created := COALESCE((v_prom->>'created')::boolean, false);

      v_vres := public.fn_promote_variants_of_parent(p_supplier_id, v_par.supplier_reference);
      IF NOT COALESCE((v_vres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'variantes_falharam:%', COALESCE(v_vres->>'error','desconhecido');
      END IF;
      v_vcount := COALESCE((v_vres->>'variantes_promovidas')::int, 0);

      v_pais := v_pais + 1;
      IF v_created THEN v_novos := v_novos + 1; END IF;
      v_var := v_var + v_vcount;

    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra || jsonb_build_object('ref', v_par.supplier_reference, 'erro', SQLERRM);
      END IF;
      BEGIN
        UPDATE public.supplier_products_raw r
           SET process_errors = jsonb_build_object(
                 'stage','promote','parent', v_par.supplier_reference,
                 'erro', SQLERRM, 'at', now())
         WHERE r.supplier_id = p_supplier_id
           AND r.status IN ('pending','failed')
           AND r.id IN (
             SELECT pv.raw_id FROM public.produtos_padronizacao_variantes pv
              WHERE pv.supplier_id = p_supplier_id
                AND pv.parent_reference = v_par.supplier_reference
                AND pv.raw_id IS NOT NULL
             UNION
             SELECT pp.raw_id FROM public.produtos_padronizacao pp
              WHERE pp.id = v_par.id AND pp.raw_id IS NOT NULL);
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END;
  END LOOP;

  -- SWEEP 2026-06-11: variantes 'standardized' órfãs (pai já no Gold).
  FOR v_par IN
    SELECT DISTINCT pv.parent_reference AS supplier_reference
    FROM public.produtos_padronizacao_variantes pv
    JOIN public.products p
      ON p.supplier_id = pv.supplier_id
     AND p.supplier_reference = pv.parent_reference
    WHERE pv.supplier_id = p_supplier_id
      AND pv.status = 'standardized'
      AND NULLIF(pv.parent_reference, '') IS NOT NULL
  LOOP
    BEGIN
      v_vres := public.fn_promote_variants_of_parent(p_supplier_id, v_par.supplier_reference);
      IF NOT COALESCE((v_vres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'sweep_falhou:%', COALESCE(v_vres->>'error','desconhecido');
      END IF;
      v_orfas := v_orfas + COALESCE((v_vres->>'variantes_promovidas')::int, 0);
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('ref', v_par.supplier_reference, 'stage', 'sweep', 'erro', SQLERRM);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'supplier_id', p_supplier_id,
    'pais_promovidos', v_pais, 'pais_novos', v_novos, 'variantes_promovidas', v_var,
    'variantes_orfas_promovidas', v_orfas,
    'erros', v_erros, 'amostra_erros', v_err_amostra,
    'segundos', round(extract(epoch FROM clock_timestamp()-v_t0)::numeric,1));
END $function$;

CREATE OR REPLACE FUNCTION public.process_pending_batches()
 RETURNS TABLE(batch_id uuid, products_processed integer, status text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sup  RECORD;
  v_par  RECORD;
  v_std  jsonb;
  v_prom jsonb;
  v_vp   jsonb;
  v_cnt  integer;
BEGIN
  FOR v_sup IN
      SELECT ss.supplier_id
      FROM public.supplier_settings ss
      WHERE COALESCE(ss.auto_sync_enabled, false) = true
        AND EXISTS (
          SELECT 1 FROM public.supplier_products_raw r
          WHERE r.supplier_id = ss.supplier_id AND r.status = 'pending'
        )
  LOOP
      v_std  := public.fn_standardize_supplier(v_sup.supplier_id, 1000);
      v_prom := public.fn_promote_supplier(v_sup.supplier_id, NULL);

      batch_id           := NULL::uuid;
      products_processed := COALESCE((v_prom->>'pais_promovidos')::integer, 0);
      status := CASE
                  WHEN COALESCE((v_std->>'erros')::int, 0) = 0
                   AND COALESCE((v_prom->>'erros')::int, 0) = 0 THEN 'SUCCESS'
                  ELSE 'PARTIAL'
                END;
      RETURN NEXT;
  END LOOP;

  -- Robustez (Fase 9): staging standardized órfão (sem raw pendente).
  FOR v_sup IN
      SELECT DISTINCT x.supplier_id
      FROM (
        SELECT pp.supplier_id FROM public.produtos_padronizacao pp WHERE pp.status='standardized'
        UNION
        SELECT pv2.supplier_id FROM public.produtos_padronizacao_variantes pv2 WHERE pv2.status='standardized'
      ) x
      WHERE NOT EXISTS (
        SELECT 1 FROM public.supplier_products_raw r
        WHERE r.supplier_id = x.supplier_id AND r.status = 'pending'
      )
  LOOP
      -- pads órfãos (promove pai + variantes)
      v_prom := public.fn_promote_supplier(v_sup.supplier_id, NULL);
      v_cnt  := COALESCE((v_prom->>'pais_promovidos')::integer, 0);

      -- variantes órfãs cujo pai JÁ está promoted (fn_promote_supplier não cobre)
      FOR v_par IN
          SELECT DISTINCT pv3.parent_reference
          FROM public.produtos_padronizacao_variantes pv3
          WHERE pv3.supplier_id = v_sup.supplier_id AND pv3.status='standardized'
            AND NULLIF(pv3.parent_reference,'') IS NOT NULL
      LOOP
          v_vp := public.fn_promote_variants_of_parent(v_sup.supplier_id, v_par.parent_reference);
      END LOOP;

      batch_id           := NULL::uuid;
      products_processed := v_cnt;
      status := CASE WHEN COALESCE((v_prom->>'erros')::int,0)=0 THEN 'SUCCESS' ELSE 'PARTIAL' END;
      RETURN NEXT;
  END LOOP;

  RETURN;
END;
$function$;

DO $acl$
DECLARE v_dif text;
BEGIN
  SELECT string_agg(a.fn, ', ') INTO v_dif
  FROM _acl_antes a
  JOIN pg_proc p ON p.oid = a.fn::regprocedure
  WHERE pg_get_userbyid(p.proowner) IS DISTINCT FROM a.dono OR p.proacl::text IS DISTINCT FROM a.acl;
  IF v_dif IS NOT NULL THEN
    RAISE EXCEPTION 'rollback 1.2: dono/ACL mudou em: %', v_dif;
  END IF;
END
$acl$;
DROP TABLE pg_temp._acl_antes;

DO $post$
BEGIN
  IF md5(pg_get_functiondef('public.fn_promote_supplier(uuid,integer)'::regprocedure)) <> 'e5ce680895d67048a3680a0d3615cc9e'
     OR md5(pg_get_functiondef('public.process_pending_batches()'::regprocedure)) <> 'eda63777949bbd25efe7e0273e587e2c' THEN
    RAISE EXCEPTION 'pós-check rollback 1.2: md5 não voltou ao vivo de 10/12/2026';
  END IF;
END
$post$;
