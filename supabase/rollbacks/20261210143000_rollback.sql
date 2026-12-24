-- Rollback de 20261209190000_f4a_categoria_dados_pendencias_e_funcoes_que_apagavam
-- Nada e apagado: as copias de seguranca e as tabelas com linha ficam (renomeadas); so saem objetos vazios.
-- ATENCAO: devolve fn_spr_history_purge e fn_remove_orphan_color_links aos textos antigos, que APAGAM dado.
-- So rodar com ordem do dono.

-- ── dados: categoria, PCA e Prata como estavam ───────────────────────────────────────────────────
DO $rb$
DECLARE n_p int; n_a int; n_c int; n_r int; n_s int;
BEGIN
  IF to_regclass('public._bkp_f4a_products_cat_20261209190000') IS NULL THEN
    RAISE EXCEPTION 'rollback 20261209190000: copia de seguranca da categoria nao existe; abortado';
  END IF;
  PERFORM set_config('app.write_source', 'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- vinculos da PCA criados pela migration (nao existiam antes) saem
  DELETE FROM public.product_category_assignments a
   USING public._bkp_f4a_pca_criadas_20261209190000 c WHERE c.id = a.id;
  GET DIAGNOSTICS n_c = ROW_COUNT;

  -- vinculos arquivados voltam (a copia de seguranca tem a linha inteira)
  INSERT INTO public.product_category_assignments (id, product_id, category_id, is_primary, display_order, created_at)
  SELECT b.id, b.product_id, b.category_id, false, b.display_order, b.created_at
    FROM public._bkp_f4a_pca_20261209190000 b
   WHERE NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.id = b.id)
     AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = b.product_id AND a.category_id = b.category_id);
  GET DIAGNOSTICS n_r = ROW_COUNT;

  -- conferencia: os vinculos secundarios em categoria inativa sem substituta (decisao do dono, 09/12; ex.: SKU 53569)
  -- arquivados pela migration estao de volta na PCA. As pendencias desse caso (nascidas resolvidas) ficam na tabela
  -- produtos_categoria_pendencias, que mais abaixo vira copia (renomeada), nada se apaga.
  SELECT count(*) INTO n_s FROM public.product_category_assignments_arquivo x
   WHERE x.motivo LIKE 'F4a: vinculo secundario em categoria inativa sem substituta%'
     AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.id = x.id);
  IF n_s > 0 THEN
    RAISE WARNING 'rollback 20261209190000: % vinculo(s) secundario(s) arquivado(s) nao voltaram para a PCA (conferir a tabela _bkp_product_category_assignments_arquivo_20261209190000_revert*, nome truncado em 63 caracteres)', n_s;
  END IF;

  -- principal solta antes de recolocar (indice unico parcial); categoria e principal de cada vinculo como estavam
  UPDATE public.product_category_assignments a SET is_primary = false
   WHERE is_primary AND EXISTS (SELECT 1 FROM public._bkp_f4a_pca_20261209190000 b WHERE b.id = a.id);
  UPDATE public.product_category_assignments a SET category_id = b.category_id
    FROM public._bkp_f4a_pca_20261209190000 b WHERE b.id = a.id AND a.category_id IS DISTINCT FROM b.category_id;
  UPDATE public.product_category_assignments a SET is_primary = b.is_primary
    FROM public._bkp_f4a_pca_20261209190000 b WHERE b.id = a.id AND a.is_primary IS DISTINCT FROM b.is_primary;

  -- produto: categoria como estava
  UPDATE public.products p
     SET category_id = b.category_id, main_category_id = b.main_category_id, category_name = b.category_name,
         locked_fields = b.locked_fields
    FROM public._bkp_f4a_products_cat_20261209190000 b
   WHERE b.product_id = p.id
     AND (p.category_id IS DISTINCT FROM b.category_id OR p.main_category_id IS DISTINCT FROM b.main_category_id
          OR p.category_name IS DISTINCT FROM b.category_name OR p.locked_fields IS DISTINCT FROM b.locked_fields);
  GET DIAGNOSTICS n_p = ROW_COUNT;

  -- Prata: categoria decidida como estava
  PERFORM set_config('app.categoria_decisor', 'on', true);
  UPDATE public.produtos_padronizacao s
     SET categoria_id = b.categoria_id, categoria_origem = b.categoria_origem, categoria_decidida_em = b.categoria_decidida_em
    FROM public._bkp_f4a_pad_cat_20261209190000 b
   WHERE b.padronizacao_id = s.id
     AND (s.categoria_id IS DISTINCT FROM b.categoria_id OR s.categoria_origem IS DISTINCT FROM b.categoria_origem
          OR s.categoria_decidida_em IS DISTINCT FROM b.categoria_decidida_em);
  GET DIAGNOSTICS n_a = ROW_COUNT;
  PERFORM set_config('app.categoria_decisor', 'off', true);
  RAISE NOTICE 'rollback F4a: % vinculos criados removidos, % devolvidos do arquivo, % produtos e % Pratas devolvidos', n_c, n_r, n_p, n_a;
END
$rb$;

-- ── tabelas: as que tem linha viram copia (nada e apagado); as vazias saem ─────────────────────────
DO $rb$
DECLARE t text; n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['produtos_categoria_pendencias', 'product_category_assignments_arquivo'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
      IF n > 0 THEN
        EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t, '_bkp_' || t || '_20261209190000_revertido');
      ELSE
        EXECUTE format('DROP TABLE public.%I', t);
      END IF;
    END IF;
  END LOOP;
  -- copias de seguranca ficam, com o sufixo de revertido (uma nova aplicacao cria copias novas)
  FOREACH t IN ARRAY ARRAY['_bkp_f4a_products_cat_20261209190000', '_bkp_f4a_pca_20261209190000',
                           '_bkp_f4a_pad_cat_20261209190000', '_bkp_f4a_pca_criadas_20261209190000'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t, t || '_revertido');
    END IF;
  END LOOP;
END
$rb$;

-- ── funcoes: textos de antes ───────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_promote_category_fallback(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  BEGIN
    SELECT c.category_id INTO v_id
    FROM public.classify_xbz_category(p_name) c
    ORDER BY CASE c.confidence WHEN 'alta' THEN 1 WHEN 'média' THEN 2 ELSE 3 END
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN v_id := NULL;
  END;
  IF v_id IS NULL THEN
    v_id := public.fn_classify_category_residual(p_name);
  END IF;
  RETURN v_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.fn_spr_history_purge(p_keep_months integer DEFAULT 24)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v int;
BEGIN
  IF p_keep_months IS NULL OR p_keep_months < 1 THEN
    RAISE EXCEPTION 'p_keep_months deve ser >= 1 (recebido: %)', p_keep_months;
  END IF;
  WITH latest AS (
    SELECT DISTINCT ON (raw_id) id FROM public.supplier_products_raw_history
    ORDER BY raw_id, captured_at DESC
  ), del AS (
    DELETE FROM public.supplier_products_raw_history h
    WHERE h.captured_at < now() - make_interval(months => p_keep_months)
      AND h.id NOT IN (SELECT id FROM latest)
    RETURNING 1
  ) SELECT count(*) INTO v FROM del;
  RETURN v;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.fn_remove_orphan_color_links(p_product_id uuid, p_old_color_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_count_removed INTEGER := 0;
    v_has_other_variants BOOLEAN;
    v_category_id UUID;
BEGIN
    -- ========================================
    -- VALIDAÇÃO
    -- ========================================
    IF p_product_id IS NULL OR p_old_color_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Parâmetros inválidos',
            'removed', 0
        );
    END IF;
    
    -- ========================================
    -- Para cada categoria vinculada a essa cor
    -- ========================================
    FOR v_category_id IN
        SELECT cc.category_id
        FROM category_colors cc
        WHERE cc.color_group_id = p_old_color_id
          AND cc.is_active = true
    LOOP
        -- Verifica se ainda existem outras variantes com essa cor
        SELECT EXISTS(
            SELECT 1 
            FROM product_variants pv
            WHERE pv.product_id = p_product_id
              AND pv.color_id = p_old_color_id
        ) INTO v_has_other_variants;
        
        -- Se não há mais variantes com essa cor, remove o vínculo
        IF NOT v_has_other_variants THEN
            DELETE FROM product_category_assignments
            WHERE product_id = p_product_id
              AND category_id = v_category_id
              AND is_primary = false;  -- Só remove vínculos por cor (não primários)
            
            IF FOUND THEN
                v_count_removed := v_count_removed + 1;
            END IF;
        END IF;
    END LOOP;
    
    RETURN jsonb_build_object(
        'success', true,
        'product_id', p_product_id,
        'old_color_id', p_old_color_id,
        'removed', v_count_removed
    );
END;
$function$;

DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.fn_remove_orphan_color_links(uuid, uuid) TO anon;
  END IF;
END
$grants$;
