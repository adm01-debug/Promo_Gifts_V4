CREATE OR REPLACE FUNCTION public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_pid uuid; v_org uuid; pv RECORD; v_vid uuid; v_count int := 0; v_attrs jsonb;
  v_existing_pid uuid;
  -- 1.1 (Medallion): colisao de SKU entre produtos e campos opcionais da Prata -> Ouro
  v_colisoes int := 0; v_col_amostra jsonb := '[]'::jsonb;
  v_cost numeric; v_cp2 numeric; v_thumb text; v_imgs jsonb; v_vids jsonb; v_mult int;
  v_mq1 int; v_mq2 int; v_mq3 int; v_mq4 int; v_mq5 int;
  v_nd date[]; v_nq int[];
BEGIN
  PERFORM set_config('app.write_source','pipeline',true);
  SELECT id, organization_id INTO v_pid, v_org FROM public.products
  WHERE supplier_id=p_supplier_id AND supplier_reference=p_parent_reference;
  IF v_pid IS NULL THEN RETURN jsonb_build_object('success',false,'error','produto_pai_nao_promovido','parent',p_parent_reference); END IF;

  FOR pv IN
    SELECT * FROM public.produtos_padronizacao_variantes
    WHERE supplier_id=p_supplier_id AND parent_reference=p_parent_reference AND status='standardized'
  LOOP
    -- M2 2026-06-11: tamanho entra nos attributes (jsonb_strip_nulls ignora NULL)
    v_attrs := jsonb_strip_nulls(jsonb_build_object('cor', pv.color_name, 'codigo_cor', pv.color_code, 'hex', pv.color_hex, 'tamanho', pv.size_code));

    SELECT id, product_id INTO v_vid, v_existing_pid FROM public.product_variants WHERE sku = pv.sku;
    IF v_vid IS NULL THEN
      SELECT id, product_id INTO v_vid, v_existing_pid FROM public.product_variants
      WHERE product_id=v_pid AND supplier_sku=pv.supplier_sku;
    END IF;

    -- 1.1 (Medallion): o SKU ja existe em OUTRO produto. Antes esse v_existing_pid era lido e nunca comparado: a variante
    -- alheia era atualizada e ganhava a fonte de custo deste fornecedor. Agora a variante e recusada com o erro
    -- 'sku_colisao_entre_produtos' (gravado no raw e devolvido em colisoes_sku) e o laco segue com as demais: lancar a excecao
    -- derrubaria process_pending_batches (laco de orfas sem tratamento) e o pai inteiro em fn_promote_supplier.
    IF v_vid IS NOT NULL AND v_existing_pid IS DISTINCT FROM v_pid THEN
      v_colisoes := v_colisoes + 1;
      IF jsonb_array_length(v_col_amostra) < 10 THEN
        v_col_amostra := v_col_amostra || jsonb_build_object('sku', pv.sku, 'variante_prata', pv.id,
                                                              'produto_dono_do_sku', v_existing_pid, 'produto_pai', v_pid);
      END IF;
      RAISE WARNING 'fn_promote_variants_of_parent: sku_colisao_entre_produtos sku=% (dono=%, pai=%, fornecedor=%)',
        pv.sku, v_existing_pid, v_pid, p_supplier_id;
      IF pv.raw_id IS NOT NULL THEN
        BEGIN
          UPDATE public.supplier_products_raw r
             SET process_errors = jsonb_build_object('stage','promote_variants','erro','sku_colisao_entre_produtos',
                                                     'sku', pv.sku, 'produto_dono_do_sku', v_existing_pid, 'produto_pai', v_pid)
           WHERE r.id = pv.raw_id AND r.status IN ('pending','failed')
             AND r.process_errors IS DISTINCT FROM jsonb_build_object('stage','promote_variants','erro','sku_colisao_entre_produtos',
                                                     'sku', pv.sku, 'produto_dono_do_sku', v_existing_pid, 'produto_pai', v_pid);
        EXCEPTION WHEN OTHERS THEN NULL;  -- registrar o erro nunca pode derrubar a promocao das demais variantes
        END;
      END IF;
      CONTINUE;
    END IF;

    -- 1.1 (Medallion): campos opcionais da Prata. NULL = "sem dado novo": o UPDATE usa COALESCE(novo, atual) e nunca apaga dado valido.
    v_cost  := NULLIF(pv.cost_price, 0);
    v_cp2   := NULLIF(pv.cost_price_2, 0);
    v_thumb := CASE WHEN length(pv.supplier_thumbnail) <= 500 THEN NULLIF(btrim(pv.supplier_thumbnail), '') END;  -- VSS.supplier_thumbnail e varchar(500)
    v_imgs  := CASE WHEN jsonb_typeof(pv.supplier_images) = 'array' AND jsonb_array_length(pv.supplier_images) > 0 THEN pv.supplier_images END;
    v_vids  := CASE WHEN jsonb_typeof(pv.supplier_videos) = 'array' AND jsonb_array_length(pv.supplier_videos) > 0 THEN pv.supplier_videos END;
    v_mult  := CASE WHEN pv.sale_multiplier > 0 THEN pv.sale_multiplier END;
    v_mq1 := NULLIF(pv.min_qty_1, 0); v_mq2 := NULLIF(pv.min_qty_2, 0); v_mq3 := NULLIF(pv.min_qty_3, 0);
    v_mq4 := NULLIF(pv.min_qty_4, 0); v_mq5 := NULLIF(pv.min_qty_5, 0);
    -- janelas de reposicao: so datas FUTURAS (> hoje) e quantidades >= 0 (chk_pv_next_quantities_nonneg); a quantidade acompanha a data
    v_nd := ARRAY[CASE WHEN pv.next_date_1 > CURRENT_DATE THEN pv.next_date_1 END, CASE WHEN pv.next_date_2 > CURRENT_DATE THEN pv.next_date_2 END,
                  CASE WHEN pv.next_date_3 > CURRENT_DATE THEN pv.next_date_3 END, CASE WHEN pv.next_date_4 > CURRENT_DATE THEN pv.next_date_4 END,
                  CASE WHEN pv.next_date_5 > CURRENT_DATE THEN pv.next_date_5 END, CASE WHEN pv.next_date_6 > CURRENT_DATE THEN pv.next_date_6 END];
    v_nq := ARRAY[CASE WHEN v_nd[1] IS NOT NULL AND pv.next_quantity_1 >= 0 THEN pv.next_quantity_1 END, CASE WHEN v_nd[2] IS NOT NULL AND pv.next_quantity_2 >= 0 THEN pv.next_quantity_2 END,
                  CASE WHEN v_nd[3] IS NOT NULL AND pv.next_quantity_3 >= 0 THEN pv.next_quantity_3 END, CASE WHEN v_nd[4] IS NOT NULL AND pv.next_quantity_4 >= 0 THEN pv.next_quantity_4 END,
                  CASE WHEN v_nd[5] IS NOT NULL AND pv.next_quantity_5 >= 0 THEN pv.next_quantity_5 END, CASE WHEN v_nd[6] IS NOT NULL AND pv.next_quantity_6 >= 0 THEN pv.next_quantity_6 END];

    -- M2 2026-06-11: tamanho entra nos attributes (jsonb_strip_nulls ignora NULL)
    IF v_vid IS NULL THEN
      INSERT INTO public.product_variants (product_id, sku, supplier_sku, name, attributes, color_name, color_code, color_hex, color_id, stock_quantity, is_active, last_sync_at, last_sync_supplier_id,
                                           size_code, size_length_cm, size_width_cm, capacity_ml,
                                           next_quantity_1, next_quantity_2, next_quantity_3, next_quantity_4, next_quantity_5, next_quantity_6, next_date_1, next_date_2, next_date_3, next_date_4, next_date_5, next_date_6)
      VALUES (v_pid, pv.sku, pv.supplier_sku, COALESCE(pv.color_name, pv.sku), v_attrs,
              pv.color_name, pv.color_code, pv.color_hex, pv.color_id,
              COALESCE(pv.stock_quantity,0), COALESCE(pv.is_active,true), now(), p_supplier_id,
              pv.size_code, pv.size_length_cm, pv.size_width_cm, pv.capacity_ml,
              v_nq[1], v_nq[2], v_nq[3], v_nq[4], v_nq[5], v_nq[6], v_nd[1], v_nd[2], v_nd[3], v_nd[4], v_nd[5], v_nd[6])
      ON CONFLICT (sku) DO UPDATE SET
        supplier_sku = EXCLUDED.supplier_sku,
        attributes   = COALESCE(public.product_variants.attributes,'{}'::jsonb) || EXCLUDED.attributes,
        color_name   = COALESCE(EXCLUDED.color_name, public.product_variants.color_name),
        color_code   = COALESCE(EXCLUDED.color_code, public.product_variants.color_code),
        color_hex    = COALESCE(EXCLUDED.color_hex, public.product_variants.color_hex),
        color_id     = COALESCE(EXCLUDED.color_id, public.product_variants.color_id),
        stock_quantity = CASE WHEN public.product_variants.is_active
                              THEN COALESCE(EXCLUDED.stock_quantity, public.product_variants.stock_quantity)
                              ELSE 0 END,
        size_code      = COALESCE(EXCLUDED.size_code, public.product_variants.size_code),
        size_length_cm = COALESCE(EXCLUDED.size_length_cm, public.product_variants.size_length_cm),
        size_width_cm  = COALESCE(EXCLUDED.size_width_cm, public.product_variants.size_width_cm),
        capacity_ml    = COALESCE(EXCLUDED.capacity_ml, public.product_variants.capacity_ml),
        next_date_1 = COALESCE(v_nd[1], public.product_variants.next_date_1),
        next_quantity_1 = CASE WHEN v_nd[1] IS NULL THEN public.product_variants.next_quantity_1
                                 WHEN v_nq[1] IS NOT NULL THEN v_nq[1]
                                 WHEN public.product_variants.next_date_1 IS NOT DISTINCT FROM v_nd[1] THEN public.product_variants.next_quantity_1 END,
        next_date_2 = CASE WHEN p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND v_nd[1] IS NOT NULL THEN v_nd[2] ELSE COALESCE(v_nd[2], public.product_variants.next_date_2) END,
        next_quantity_2 = CASE WHEN v_nd[2] IS NULL THEN public.product_variants.next_quantity_2
                                 WHEN v_nq[2] IS NOT NULL THEN v_nq[2]
                                 WHEN public.product_variants.next_date_2 IS NOT DISTINCT FROM v_nd[2] THEN public.product_variants.next_quantity_2 END,
        next_date_3 = CASE WHEN p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND v_nd[1] IS NOT NULL THEN v_nd[3] ELSE COALESCE(v_nd[3], public.product_variants.next_date_3) END,
        next_quantity_3 = CASE WHEN v_nd[3] IS NULL THEN public.product_variants.next_quantity_3
                                 WHEN v_nq[3] IS NOT NULL THEN v_nq[3]
                                 WHEN public.product_variants.next_date_3 IS NOT DISTINCT FROM v_nd[3] THEN public.product_variants.next_quantity_3 END,
        next_date_4 = COALESCE(v_nd[4], public.product_variants.next_date_4),
        next_quantity_4 = CASE WHEN v_nd[4] IS NULL THEN public.product_variants.next_quantity_4
                                 WHEN v_nq[4] IS NOT NULL THEN v_nq[4]
                                 WHEN public.product_variants.next_date_4 IS NOT DISTINCT FROM v_nd[4] THEN public.product_variants.next_quantity_4 END,
        next_date_5 = COALESCE(v_nd[5], public.product_variants.next_date_5),
        next_quantity_5 = CASE WHEN v_nd[5] IS NULL THEN public.product_variants.next_quantity_5
                                 WHEN v_nq[5] IS NOT NULL THEN v_nq[5]
                                 WHEN public.product_variants.next_date_5 IS NOT DISTINCT FROM v_nd[5] THEN public.product_variants.next_quantity_5 END,
        next_date_6 = COALESCE(v_nd[6], public.product_variants.next_date_6),
        next_quantity_6 = CASE WHEN v_nd[6] IS NULL THEN public.product_variants.next_quantity_6
                                 WHEN v_nq[6] IS NOT NULL THEN v_nq[6]
                                 WHEN public.product_variants.next_date_6 IS NOT DISTINCT FROM v_nd[6] THEN public.product_variants.next_quantity_6 END,
        last_sync_at = now(), last_sync_supplier_id = EXCLUDED.last_sync_supplier_id
      RETURNING id INTO v_vid;
    ELSE
      UPDATE public.product_variants SET
        attributes = COALESCE(attributes,'{}'::jsonb) || v_attrs,
        color_name=COALESCE(pv.color_name,color_name), color_code=COALESCE(pv.color_code,color_code),
        color_hex=COALESCE(pv.color_hex,color_hex), color_id=COALESCE(pv.color_id,color_id),
        stock_quantity = CASE WHEN is_active THEN COALESCE(pv.stock_quantity, stock_quantity) ELSE 0 END,
        size_code=COALESCE(pv.size_code,size_code),
        size_length_cm=COALESCE(pv.size_length_cm,size_length_cm),
        size_width_cm=COALESCE(pv.size_width_cm,size_width_cm),
        capacity_ml=COALESCE(pv.capacity_ml,capacity_ml),
        next_date_1 = COALESCE(v_nd[1], product_variants.next_date_1),
        next_quantity_1 = CASE WHEN v_nd[1] IS NULL THEN product_variants.next_quantity_1
                                 WHEN v_nq[1] IS NOT NULL THEN v_nq[1]
                                 WHEN product_variants.next_date_1 IS NOT DISTINCT FROM v_nd[1] THEN product_variants.next_quantity_1 END,
        next_date_2 = CASE WHEN p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND v_nd[1] IS NOT NULL THEN v_nd[2] ELSE COALESCE(v_nd[2], product_variants.next_date_2) END,
        next_quantity_2 = CASE WHEN v_nd[2] IS NULL THEN product_variants.next_quantity_2
                                 WHEN v_nq[2] IS NOT NULL THEN v_nq[2]
                                 WHEN product_variants.next_date_2 IS NOT DISTINCT FROM v_nd[2] THEN product_variants.next_quantity_2 END,
        next_date_3 = CASE WHEN p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND v_nd[1] IS NOT NULL THEN v_nd[3] ELSE COALESCE(v_nd[3], product_variants.next_date_3) END,
        next_quantity_3 = CASE WHEN v_nd[3] IS NULL THEN product_variants.next_quantity_3
                                 WHEN v_nq[3] IS NOT NULL THEN v_nq[3]
                                 WHEN product_variants.next_date_3 IS NOT DISTINCT FROM v_nd[3] THEN product_variants.next_quantity_3 END,
        next_date_4 = COALESCE(v_nd[4], product_variants.next_date_4),
        next_quantity_4 = CASE WHEN v_nd[4] IS NULL THEN product_variants.next_quantity_4
                                 WHEN v_nq[4] IS NOT NULL THEN v_nq[4]
                                 WHEN product_variants.next_date_4 IS NOT DISTINCT FROM v_nd[4] THEN product_variants.next_quantity_4 END,
        next_date_5 = COALESCE(v_nd[5], product_variants.next_date_5),
        next_quantity_5 = CASE WHEN v_nd[5] IS NULL THEN product_variants.next_quantity_5
                                 WHEN v_nq[5] IS NOT NULL THEN v_nq[5]
                                 WHEN product_variants.next_date_5 IS NOT DISTINCT FROM v_nd[5] THEN product_variants.next_quantity_5 END,
        next_date_6 = COALESCE(v_nd[6], product_variants.next_date_6),
        next_quantity_6 = CASE WHEN v_nd[6] IS NULL THEN product_variants.next_quantity_6
                                 WHEN v_nq[6] IS NOT NULL THEN v_nq[6]
                                 WHEN product_variants.next_date_6 IS NOT DISTINCT FROM v_nd[6] THEN product_variants.next_quantity_6 END,
        last_sync_at=now(), last_sync_supplier_id=p_supplier_id
      WHERE id=v_vid;
    END IF;

    -- 1.1 (Medallion): a fonte de custo nasce SEMPRE (antes so com custo > 0 e as variantes sem custo ficavam sem VSS). Custo 0 vira NULL
    -- (chk_vss_cost_price_not_zero aceita NULL, nao 0). organization_id e NOT NULL na VSS: produto sem organizacao nao ganha VSS.
    IF v_org IS NOT NULL THEN
      INSERT INTO public.variant_supplier_sources (organization_id, variant_id, supplier_id, cost_price, supplier_sku, supplier_color_code, supplier_color_name, is_active, source, last_synced_at,
                                                   quantity, supplier_thumbnail, supplier_images, supplier_videos, sale_multiplier, cost_price_2, supplier_ipi_rate,
                                                   min_qty_1, min_qty_2, min_qty_3, min_qty_4, min_qty_5,
                                                   next_quantity_1, next_quantity_2, next_quantity_3, next_quantity_4, next_quantity_5, next_quantity_6, next_date_1, next_date_2, next_date_3, next_date_4, next_date_5, next_date_6)
      VALUES (v_org, v_vid, p_supplier_id, v_cost, pv.supplier_sku, pv.color_code, pv.color_name, true, 'silver', now(),
              -- fonte NOVA: quantidade inicial = estoque que a variante ja tem no Ouro (so se nao ha outra fonte ativa); evita zerar o
              -- cache de estoque do produto no gatilho da VSS. Nunca le o estoque da Prata. Em conflito (fonte existente) nao e usada.
              CASE WHEN EXISTS (SELECT 1 FROM public.variant_supplier_sources o WHERE o.variant_id = v_vid AND o.is_active)
                   THEN 0 ELSE COALESCE((SELECT x.stock_quantity FROM public.product_variants x WHERE x.id = v_vid), 0) END,
              v_thumb, COALESCE(v_imgs, '[]'::jsonb), COALESCE(v_vids, '[]'::jsonb), COALESCE(v_mult, 1), v_cp2, pv.supplier_ipi_rate,
              v_mq1, v_mq2, v_mq3, v_mq4, v_mq5,
              v_nq[1], v_nq[2], v_nq[3], v_nq[4], v_nq[5], v_nq[6], v_nd[1], v_nd[2], v_nd[3], v_nd[4], v_nd[5], v_nd[6])
      ON CONFLICT (variant_id, supplier_id) DO UPDATE SET
        cost_price          = COALESCE(v_cost, variant_supplier_sources.cost_price),
        supplier_sku        = COALESCE(EXCLUDED.supplier_sku, variant_supplier_sources.supplier_sku),
        supplier_color_code = COALESCE(EXCLUDED.supplier_color_code, variant_supplier_sources.supplier_color_code),
        supplier_color_name = COALESCE(EXCLUDED.supplier_color_name, variant_supplier_sources.supplier_color_name),
        is_active           = EXCLUDED.is_active,
        source              = EXCLUDED.source,
        last_synced_at      = EXCLUDED.last_synced_at,
        supplier_thumbnail  = COALESCE(v_thumb, variant_supplier_sources.supplier_thumbnail),
        supplier_images     = COALESCE(v_imgs, variant_supplier_sources.supplier_images),
        supplier_videos     = COALESCE(v_vids, variant_supplier_sources.supplier_videos),
        sale_multiplier     = COALESCE(v_mult, variant_supplier_sources.sale_multiplier),
        cost_price_2        = COALESCE(v_cp2, variant_supplier_sources.cost_price_2),
        supplier_ipi_rate   = COALESCE(pv.supplier_ipi_rate, variant_supplier_sources.supplier_ipi_rate),
        min_qty_1           = COALESCE(v_mq1, variant_supplier_sources.min_qty_1),
        min_qty_2           = COALESCE(v_mq2, variant_supplier_sources.min_qty_2),
        min_qty_3           = COALESCE(v_mq3, variant_supplier_sources.min_qty_3),
        min_qty_4           = COALESCE(v_mq4, variant_supplier_sources.min_qty_4),
        min_qty_5           = COALESCE(v_mq5, variant_supplier_sources.min_qty_5),
        next_date_1 = COALESCE(v_nd[1], variant_supplier_sources.next_date_1),
        next_quantity_1 = CASE WHEN v_nd[1] IS NULL THEN variant_supplier_sources.next_quantity_1
                                 WHEN v_nq[1] IS NOT NULL THEN v_nq[1]
                                 WHEN variant_supplier_sources.next_date_1 IS NOT DISTINCT FROM v_nd[1] THEN variant_supplier_sources.next_quantity_1 END,
        next_date_2 = CASE WHEN p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND v_nd[1] IS NOT NULL THEN v_nd[2] ELSE COALESCE(v_nd[2], variant_supplier_sources.next_date_2) END,
        next_quantity_2 = CASE WHEN v_nd[2] IS NULL THEN variant_supplier_sources.next_quantity_2
                                 WHEN v_nq[2] IS NOT NULL THEN v_nq[2]
                                 WHEN variant_supplier_sources.next_date_2 IS NOT DISTINCT FROM v_nd[2] THEN variant_supplier_sources.next_quantity_2 END,
        next_date_3 = CASE WHEN p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' AND v_nd[1] IS NOT NULL THEN v_nd[3] ELSE COALESCE(v_nd[3], variant_supplier_sources.next_date_3) END,
        next_quantity_3 = CASE WHEN v_nd[3] IS NULL THEN variant_supplier_sources.next_quantity_3
                                 WHEN v_nq[3] IS NOT NULL THEN v_nq[3]
                                 WHEN variant_supplier_sources.next_date_3 IS NOT DISTINCT FROM v_nd[3] THEN variant_supplier_sources.next_quantity_3 END,
        next_date_4 = COALESCE(v_nd[4], variant_supplier_sources.next_date_4),
        next_quantity_4 = CASE WHEN v_nd[4] IS NULL THEN variant_supplier_sources.next_quantity_4
                                 WHEN v_nq[4] IS NOT NULL THEN v_nq[4]
                                 WHEN variant_supplier_sources.next_date_4 IS NOT DISTINCT FROM v_nd[4] THEN variant_supplier_sources.next_quantity_4 END,
        next_date_5 = COALESCE(v_nd[5], variant_supplier_sources.next_date_5),
        next_quantity_5 = CASE WHEN v_nd[5] IS NULL THEN variant_supplier_sources.next_quantity_5
                                 WHEN v_nq[5] IS NOT NULL THEN v_nq[5]
                                 WHEN variant_supplier_sources.next_date_5 IS NOT DISTINCT FROM v_nd[5] THEN variant_supplier_sources.next_quantity_5 END,
        next_date_6 = COALESCE(v_nd[6], variant_supplier_sources.next_date_6),
        next_quantity_6 = CASE WHEN v_nd[6] IS NULL THEN variant_supplier_sources.next_quantity_6
                                 WHEN v_nq[6] IS NOT NULL THEN v_nq[6]
                                 WHEN variant_supplier_sources.next_date_6 IS NOT DISTINCT FROM v_nd[6] THEN variant_supplier_sources.next_quantity_6 END;
    END IF;

    UPDATE public.produtos_padronizacao_variantes SET status='promoted', variant_id=v_vid, updated_at=now() WHERE id=pv.id;

    -- 3-fases: raw concluída ao chegar no Gold. FIX: limpa process_errors
    -- (promoção bem-sucedida supera erro anterior; respeita chk_spr_no_processed_with_errors).
    IF pv.raw_id IS NOT NULL THEN
      UPDATE public.supplier_products_raw
         SET status='processed', processed_at=now(), product_id=v_pid, variant_id=v_vid,
             process_errors=NULL
       WHERE id=pv.raw_id AND status <> 'processed';
    END IF;

    v_count := v_count + 1;
  END LOOP;
  RETURN jsonb_build_object('success',true,'product_id',v_pid,'variantes_promovidas',v_count,
                            'colisoes_sku',v_colisoes,'amostra_colisoes',v_col_amostra);
END;
$function$
