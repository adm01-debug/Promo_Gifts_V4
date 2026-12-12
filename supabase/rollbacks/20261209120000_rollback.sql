-- Rollback da 20261209120000_arquivo_dados_produto
-- Tira os gatilhos de arquivamento, devolve fn_asia_site_promote_to_gold e
-- fn_request_product_deactivation ao corpo anterior e RENOMEIA o arquivo (nada é apagado):
-- public.product_data_archive -> public._bkp_product_data_archive_20261209120000, com as linhas já
-- arquivadas. A função e os gatilhos de imutabilidade ficam junto da tabela renomeada.
-- Atenção: o corpo antigo de fn_asia_site_promote_to_gold volta a fazer DELETE em products
-- (passo zumbis); com a 20261209020000 aplicada ele falha se houver zumbi.

DROP TRIGGER IF EXISTS trg_arquivo_product_variants ON public.product_variants;
DROP TRIGGER IF EXISTS trg_arquivo_product_category_assignments ON public.product_category_assignments;
DROP TRIGGER IF EXISTS trg_arquivo_product_customization_prices ON public.product_customization_prices;
DROP TRIGGER IF EXISTS trg_arquivo_product_print_positions ON public.product_print_positions;
DROP TRIGGER IF EXISTS trg_arquivo_product_materials ON public.product_materials;
DROP TRIGGER IF EXISTS trg_arquivo_product_properties ON public.product_properties;
DROP TRIGGER IF EXISTS trg_arquivo_product_notebook_features ON public.product_notebook_features;
DROP TRIGGER IF EXISTS trg_arquivo_product_relationships ON public.product_relationships;
DROP TRIGGER IF EXISTS trg_arquivo_product_similarity_group_members ON public.product_similarity_group_members;
DROP TRIGGER IF EXISTS trg_arquivo_product_novelties ON public.product_novelties;
DROP TRIGGER IF EXISTS trg_arquivo_product_ai_history ON public.product_ai_history;
DROP TRIGGER IF EXISTS trg_arquivo_stock_snapshots ON public.stock_snapshots;
DROP TRIGGER IF EXISTS trg_arquivo_stock_daily_summary ON public.stock_daily_summary;
DROP TRIGGER IF EXISTS trg_arquivo_print_area_techniques ON public.print_area_techniques;
DROP TRIGGER IF EXISTS trg_arquivo_variant_supplier_sources ON public.variant_supplier_sources;
DROP TRIGGER IF EXISTS trg_arquivo_product_tags ON public.product_tags;
DROP TRIGGER IF EXISTS trg_arquivo_product_kit_components ON public.product_kit_components;
DROP TRIGGER IF EXISTS trg_arquivo_kit_component_print_areas ON public.kit_component_print_areas;
DROP TRIGGER IF EXISTS trg_arquivo_component_media ON public.component_media;
DROP TRIGGER IF EXISTS trg_arquivo_product_target_audiences ON public.product_target_audiences;
DROP TRIGGER IF EXISTS trg_arquivo_product_commemorative_dates ON public.product_commemorative_dates;
DROP TRIGGER IF EXISTS trg_arquivo_product_endomarketing ON public.product_endomarketing;
DROP TRIGGER IF EXISTS trg_arquivo_video_variant_links ON public.video_variant_links;

DROP FUNCTION IF EXISTS public.fn_archive_deleted_product_row();

-- soft-delete-exempt: nenhuma tabela é criada aqui; é só o renome do arquivo para cópia de segurança
ALTER TABLE IF EXISTS public.product_data_archive RENAME TO _bkp_product_data_archive_20261209120000;
ALTER INDEX IF EXISTS public.product_data_archive_pkey RENAME TO _bkp_product_data_archive_20261209120000_pkey;
ALTER INDEX IF EXISTS public.product_data_archive_product_idx RENAME TO _bkp_product_data_archive_20261209120000_product_idx;
ALTER INDEX IF EXISTS public.product_data_archive_tabela_idx RENAME TO _bkp_product_data_archive_20261209120000_tabela_idx;
ALTER SEQUENCE IF EXISTS public.product_data_archive_id_seq RENAME TO _bkp_product_data_archive_20261209120000_id_seq;
COMMENT ON TABLE public._bkp_product_data_archive_20261209120000 IS
  'Cópia de segurança do arquivo product_data_archive (rollback da 20261209120000). Imutável; não apagar.';

-- corpo anterior de fn_request_product_deactivation
CREATE OR REPLACE FUNCTION public.fn_request_product_deactivation(p_product_id uuid, p_reason text, p_reason_code text DEFAULT 'manual'::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_p    products%ROWTYPE;
  v_uid  uuid := auth.uid();
  v_req  uuid;
  v_name text;
BEGIN
  -- Validar produto
  SELECT * INTO v_p FROM products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'produto_nao_encontrado');
  END IF;

  IF NOT v_p.is_active THEN
    RETURN jsonb_build_object('ok', false, 'error', 'produto_ja_inativo');
  END IF;

  -- Verificar se já existe solicitação pending para este produto
  IF EXISTS (
    SELECT 1 FROM product_deactivation_requests
    WHERE product_id = p_product_id AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ja_existe_solicitacao_pendente',
      'hint', 'Use fn_list_deactivation_requests() para ver pendentes');
  END IF;

  -- Nome do usuário solicitante
  SELECT COALESCE(raw_user_meta_data->>'full_name', email)
  INTO v_name FROM auth.users WHERE id = v_uid;

  INSERT INTO product_deactivation_requests (
    product_id, supplier_id, supplier_reference, product_name,
    reason, reason_code, notes,
    requested_by, requested_by_name, status
  )
  VALUES (
    p_product_id, v_p.supplier_id, v_p.supplier_reference, v_p.name,
    p_reason, p_reason_code, p_notes,
    v_uid, COALESCE(v_name,'sistema'), 'pending'
  )
  RETURNING id INTO v_req;

  RETURN jsonb_build_object(
    'ok', true,
    'request_id', v_req,
    'product_id', p_product_id,
    'product_name', v_p.name,
    'supplier_reference', v_p.supplier_reference,
    'status', 'pending',
    'message', 'Solicitação criada. Aguarda aprovação de administrador.'
  );
END;
$function$;

-- corpo anterior de fn_asia_site_promote_to_gold
CREATE OR REPLACE FUNCTION public.fn_asia_site_promote_to_gold(p_limit integer DEFAULT NULL::integer, p_only_new boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ASIA     uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_linked   int  := 0;
  v_phys     int  := 0;
  v_scalars  int  := 0;
  v_promoted int  := 0;
  v_zombies  int  := 0;
BEGIN

  -- ── STEP -1: Limpar produtos-zombie com supplier_reference IS NULL
  WITH zombie_candidates AS (
    SELECT p.id AS zombie_id
    FROM products p
    WHERE p.supplier_id = v_ASIA
      AND (p.supplier_reference IS NULL OR p.supplier_reference = '')
      AND p.is_active = false
      AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id=p.id AND pi.is_active=true)
      AND NOT EXISTS (SELECT 1 FROM product_videos pv WHERE pv.product_id=p.id AND pv.is_active=true)
      AND EXISTS (
        SELECT 1 FROM products p2
        WHERE p2.supplier_id = v_ASIA
          AND p2.is_active = true
          AND p2.supplier_reference IS NOT NULL
          AND lower(trim(p2.name)) = lower(trim(p.name))
      )
  )
  DELETE FROM product_variants pv2
  USING zombie_candidates zc
  WHERE pv2.product_id = zc.zombie_id;

  WITH zombie_products AS (
    SELECT p.id AS zombie_id
    FROM products p
    WHERE p.supplier_id = v_ASIA
      AND (p.supplier_reference IS NULL OR p.supplier_reference = '')
      AND p.is_active = false
      AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id=p.id AND pi.is_active=true)
      AND NOT EXISTS (SELECT 1 FROM product_videos pv WHERE pv.product_id=p.id AND pv.is_active=true)
      AND EXISTS (
        SELECT 1 FROM products p2
        WHERE p2.supplier_id = v_ASIA AND p2.is_active = true
          AND p2.supplier_reference IS NOT NULL
          AND lower(trim(p2.name)) = lower(trim(p.name))
      )
  )
  DELETE FROM products p3 USING zombie_products zp WHERE p3.id = zp.zombie_id;
  GET DIAGNOSTICS v_zombies = ROW_COUNT;

  -- ── STEP 0: Vincular product_id via Silver principal
  WITH lnk AS (
    SELECT s.id, p.product_id
    FROM public.produtos_site_padronizacao s
    JOIN public.produtos_padronizacao p
      ON p.supplier_id = s.supplier_id
     AND p.supplier_reference = s.supplier_reference
    WHERE s.supplier_id = v_ASIA
      AND p.product_id IS NOT NULL
      AND s.product_id IS NULL
      AND s.status <> 'rejected'
  )
  UPDATE public.produtos_site_padronizacao t
     SET product_id = lnk.product_id, updated_at = now()
    FROM lnk WHERE t.id = lnk.id;
  GET DIAGNOSTICS v_linked = ROW_COUNT;

  CREATE TEMP TABLE _asia_site_scope ON COMMIT DROP AS
    SELECT s.* FROM public.produtos_site_padronizacao s
    WHERE s.supplier_id = v_ASIA
      AND s.product_id IS NOT NULL
      AND s.status = CASE WHEN p_only_new
                          THEN 'standardized'::public.produtos_padronizacao_status
                          ELSE s.status END
      AND s.status <> 'rejected'
    LIMIT COALESCE(p_limit, 1000000000);

  IF NOT EXISTS (SELECT 1 FROM _asia_site_scope) THEN
    RETURN jsonb_build_object(
      'linked', v_linked, 'note', 'nada_novo', 'zombies_removidos', v_zombies
    );
  END IF;

  -- (e) product_physical: peso + dimensoes (incluindo circumference_cm)
  INSERT INTO public.product_physical (
    product_id, weight_g, height_cm, width_cm, length_cm, circumference_cm
  )
  SELECT
    product_id,
    weight_g::numeric,
    height_cm,
    width_cm,
    depth_cm,
    circumference_cm
  FROM _asia_site_scope
  WHERE weight_g IS NOT NULL OR height_cm IS NOT NULL
     OR width_cm IS NOT NULL  OR depth_cm IS NOT NULL
     OR circumference_cm IS NOT NULL
  ON CONFLICT (product_id) DO UPDATE SET
    weight_g         = COALESCE(public.product_physical.weight_g,         EXCLUDED.weight_g),
    height_cm        = COALESCE(public.product_physical.height_cm,        EXCLUDED.height_cm),
    width_cm         = COALESCE(public.product_physical.width_cm,         EXCLUDED.width_cm),
    length_cm        = COALESCE(public.product_physical.length_cm,        EXCLUDED.length_cm),
    circumference_cm = COALESCE(public.product_physical.circumference_cm, EXCLUDED.circumference_cm),
    updated_at = now();
  GET DIAGNOSTICS v_phys = ROW_COUNT;

  -- (f) products: propagar circumference_cm diretamente na tabela Gold
  -- (fill-only — não sobrescreve valor já preenchido manualmente)
  UPDATE public.products p SET
    circumference_cm = COALESCE(p.circumference_cm, s.circumference_cm),
    updated_at       = now()
  FROM _asia_site_scope s
  WHERE p.id = s.product_id
    AND s.circumference_cm IS NOT NULL
    AND p.circumference_cm IS NULL;

  -- (h) products: fill-only escalares WP-exclusive
  UPDATE public.products p SET
    brand                  = COALESCE(p.brand,                  s.brand),
    min_order_quantity     = COALESCE(p.min_order_quantity,     s.moq),
    min_quantity           = COALESCE(p.min_quantity,           s.min_quantity),
    requires_minimum_order = COALESCE(p.requires_minimum_order,
                               CASE WHEN s.moq IS NOT NULL THEN (s.moq > 1) ELSE NULL END),
    sale_price             = COALESCE(p.sale_price,             s.sale_price),
    is_on_sale             = COALESCE(p.is_on_sale,             s.is_on_sale),
    suggested_price        = COALESCE(p.suggested_price,        s.regular_price),
    updated_at             = now()
  FROM _asia_site_scope s
  WHERE p.id = s.product_id
    AND (s.brand IS NOT NULL OR s.moq IS NOT NULL
      OR s.sale_price IS NOT NULL OR s.regular_price IS NOT NULL
      OR s.is_on_sale IS NOT NULL);
  GET DIAGNOSTICS v_scalars = ROW_COUNT;

  -- Marcar promovidas
  UPDATE public.produtos_site_padronizacao t
     SET status      = 'promoted'::public.produtos_padronizacao_status,
         promoted_at = now(),
         updated_at  = now()
   WHERE t.id IN (SELECT id FROM _asia_site_scope);
  GET DIAGNOSTICS v_promoted = ROW_COUNT;

  RETURN jsonb_build_object(
    'linked',            v_linked,
    'physical',          v_phys,
    'scalars',           v_scalars,
    'promoted',          v_promoted,
    'zombies_removidos', v_zombies
  );
END;
$function$;
