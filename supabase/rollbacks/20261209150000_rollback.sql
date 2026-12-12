-- Rollback da 20261209150000_esteira_vinculo_prata_e_variacoes_asia
-- Devolve fn_derive_parent_ref e fn_standardize_supplier ao corpo do banco de 02/12, tira o gatilho do vinculo
-- Ouro -> Prata, desliga a linha nova do de-para da Asia e remove fn_standardize_asia_variacoes.
-- Nada de dado de produto e apagado:
--   * produtos religados no backfill voltam a padronizacao_id = NULL (valor anterior, guardado em
--     public._bkp_products_padronizacao_id_20261209150000, que fica guardada);
--   * vinculos gravados pelo gatilho depois da migration (produtos novos) ficam;
--   * variantes da Prata criadas por fn_standardize_asia_variacoes ficam como estao.

-- 1) vinculo Ouro -> Prata
DROP TRIGGER IF EXISTS trg_pad_vincula_produto ON public.produtos_padronizacao;
DROP FUNCTION IF EXISTS public.fn_products_vincular_padronizacao();

DO $rb$
DECLARE v_trg text[]; v_t text;
BEGIN
  IF to_regclass('public._bkp_products_padronizacao_id_20261209150000') IS NOT NULL THEN
    SELECT array_agg(tgname::text) INTO v_trg
      FROM pg_trigger WHERE tgrelid = 'public.products'::regclass AND NOT tgisinternal AND tgenabled = 'O';
    ALTER TABLE public.products DISABLE TRIGGER USER;
    UPDATE public.products p
       SET padronizacao_id = b.padronizacao_id_antes
      FROM public._bkp_products_padronizacao_id_20261209150000 b
     WHERE b.product_id = p.id
       AND p.padronizacao_id IS DISTINCT FROM b.padronizacao_id_antes;
    FOREACH v_t IN ARRAY COALESCE(v_trg, ARRAY[]::text[]) LOOP
      EXECUTE format('ALTER TABLE public.products ENABLE TRIGGER %I', v_t);
    END LOOP;
  END IF;
END
$rb$;

-- 2) Asia: de-para (a linha fica, desligada), funcoes
UPDATE public.supplier_field_mappings
   SET is_active = false
 WHERE supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118'
   AND source_field = 'preco' AND target_table = 'products' AND target_field = 'cost_price';

CREATE OR REPLACE FUNCTION public.fn_derive_parent_ref(p_supplier_id uuid, p_variant_ref text, p_raw jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF p_variant_ref IS NULL OR TRIM(p_variant_ref) = '' THEN
    RETURN NULL;
  END IF;

  -- Spot | Stricker
  IF p_supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0' THEN
    RETURN COALESCE(NULLIF(TRIM(p_raw->>'ProdReference'), ''), p_variant_ref);
  END IF;

  -- XBZ Brindes
  IF p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' THEN
    RETURN COALESCE(NULLIF(TRIM(p_raw->>'CodigoAmigavel'), ''),
                   regexp_replace(p_variant_ref, '-[^-]*$', ''));
  END IF;

  -- Asia Import: usa raw_data->>'referencia' quando está presente E é diferente da variante.
  -- Esse campo foi corrigido na migration asia_bronze_fix_referencia_pai (antes era == var).
  -- Fallback: heurística sufixo-P para registros legados/descontinuados sem o campo.
  IF p_supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118' THEN
    IF p_raw IS NOT NULL
       AND NULLIF(TRIM(p_raw->>'referencia'), '') IS NOT NULL
       AND (p_raw->>'referencia') IS DISTINCT FROM p_variant_ref THEN
      RETURN TRIM(p_raw->>'referencia');
    END IF;
    -- fallback heurístico
    IF position('-' IN p_variant_ref) > 0 THEN
      RETURN regexp_replace(p_variant_ref, '-[^-]*$', '');
    ELSE
      RETURN p_variant_ref || 'P';
    END IF;
  END IF;

  -- Só Marcas: 1:1
  IF p_supplier_id = '841cd690-210a-422a-908c-7676828db272' THEN
    RETURN p_variant_ref;
  END IF;

  -- Demais: corte no último hífen
  IF position('-' IN p_variant_ref) > 0 THEN
    RETURN regexp_replace(p_variant_ref, '-[^-]*$', '');
  END IF;
  RETURN p_variant_ref;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_standardize_supplier(p_supplier_id uuid, p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_raw         RECORD;
  v_par         RECORD;
  v_vres        jsonb;
  v_pres        jsonb;
  v_variants    integer := 0;
  v_parents     integer := 0;
  v_erros       integer := 0;
  v_err_amostra jsonb   := '[]'::jsonb;
  v_touched     text[]  := ARRAY[]::text[];
  v_t0          timestamptz := clock_timestamp();
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior';
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtext('fn_standardize_supplier:'||p_supplier_id::text)::bigint) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado',
                              'supplier_id', p_supplier_id);
  END IF;

  PERFORM set_config('app.write_source', 'pipeline', true);

  FOR v_raw IN
      SELECT id, supplier_reference
      FROM public.supplier_products_raw
      WHERE supplier_id = p_supplier_id
        AND status = 'pending'
      ORDER BY imported_at NULLS LAST
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      v_vres := public.fn_standardize_variant(v_raw.id);
      IF NOT COALESCE((v_vres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'variante_falhou:%', COALESCE(v_vres->>'error', 'desconhecido');
      END IF;
      v_variants := v_variants + 1;
      v_touched  := array_append(v_touched, COALESCE(v_vres->>'parent', ''));
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('raw_id', v_raw.id, 'stage', 'variant', 'erro', SQLERRM);
      END IF;
      BEGIN
        UPDATE public.supplier_products_raw r
           SET process_errors = jsonb_build_object(
                 'stage','standardize','erro', SQLERRM, 'at', now())
         WHERE r.id = v_raw.id AND r.status IN ('pending','failed');
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END;
  END LOOP;

  FOR v_par IN
      SELECT DISTINCT parent_reference
      FROM public.produtos_padronizacao_variantes
      WHERE supplier_id = p_supplier_id
        AND parent_reference = ANY(v_touched)
        AND NULLIF(parent_reference, '') IS NOT NULL
  LOOP
    BEGIN
      v_pres := public.fn_standardize_parent(p_supplier_id, v_par.parent_reference);
      IF NOT COALESCE((v_pres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'pai_falhou_status_%: %', COALESCE(v_pres->>'status','?'),
          COALESCE(v_pres->>'error', v_pres->'errors'->0->>'error', 'sem_detalhe');
      END IF;
      v_parents := v_parents + 1;
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('parent', v_par.parent_reference, 'stage', 'parent', 'erro', SQLERRM);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true, 'supplier_id', p_supplier_id,
    'variantes_padronizadas', v_variants,
    'pais_padronizados', v_parents,
    'erros', v_erros, 'amostra_erros', v_err_amostra,
    'segundos', round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 1));
END $function$;

DROP FUNCTION IF EXISTS public.fn_standardize_asia_variacoes(uuid);
