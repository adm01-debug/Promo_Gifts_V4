-- Rollback de 20261220193000_medallion_1_5_ingestao_asia_fast_sync_bronze_prata_ouro.sql
--
-- Restaura as duas funcoes ao corpo reconstruido (baseline 20261210160000 + migrations posteriores), que e o corpo que
-- estava vivo antes da migration:
--   fn_ingest_asia_product(jsonb)   md5 4fc62f17c735f0b1e78302a1d4f72570 (search_path `public, extensions`)
--   fn_asia_stock_fast_sync(jsonb)  md5 046c321c5ffafad056a1dd9eedf86259 (search_path `public`)
-- Nao mexe em ACL: anon/authenticated continuam SEM EXECUTE (reabrir seria regressao de seguranca; o Bloco 0.4 ja revoga).
-- Nao remove stock_synced_at (as colunas sao dos Blocos 0.1/0.2 e a coluna nao e apagada por rollback).
-- Os dados gravados pela nova fast_sync no Bronze/Prata/Ouro nao sao desfeitos (sao dados validos do fornecedor).
-- TRAVA DE DERIVA: so segue se as funcoes vivas forem as desta migration (ou ja as anteriores).

SET LOCAL lock_timeout = '15s';

DO $trava$
DECLARE
  v_md5 text;
BEGIN
  v_md5 := md5(pg_get_functiondef('public.fn_ingest_asia_product(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('4c38e31d3290ae785b6cdb416a32b807', '4fc62f17c735f0b1e78302a1d4f72570') THEN
    RAISE EXCEPTION 'deriva (rollback): fn_ingest_asia_product viva (%) nao e a da migration nem a anterior', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_stock_fast_sync(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('c4aaa2dc5402ccc1aa96e2c56ce4b0f2', '046c321c5ffafad056a1dd9eedf86259') THEN
    RAISE EXCEPTION 'deriva (rollback): fn_asia_stock_fast_sync viva (%) nao e a da migration nem a anterior', v_md5;
  END IF;
END
$trava$;

CREATE OR REPLACE FUNCTION public.fn_ingest_asia_product(p_prod jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_ASIA    uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_parent  text := p_prod->>'referencia';
  v_var     jsonb;
  v_var_ref text;
  v_content jsonb;
  v_stock   jsonb;
  v_props   jsonb;
  v_chash   text;
  v_shash   text;
  v_vars    int := 0;
BEGIN
  IF v_parent IS NULL OR jsonb_typeof(p_prod->'variacoes') <> 'array' THEN
    RETURN jsonb_build_object('success', false, 'error', 'payload_invalido', 'parent', v_parent);
  END IF;

  -- Normaliza propriedades: OBJETO ou ARRAY de {slug, valor/value}
  IF jsonb_typeof(p_prod->'propriedades') = 'array' THEN
    SELECT COALESCE(jsonb_object_agg(slug, valor), '{}'::jsonb) INTO v_props
    FROM (
      SELECT DISTINCT ON (e->>'slug')
             e->>'slug' AS slug,
             COALESCE(e->>'valor', e->>'value') AS valor
      FROM jsonb_array_elements(p_prod->'propriedades') WITH ORDINALITY AS x(e, ord)
      WHERE NULLIF(e->>'slug', '') IS NOT NULL
      ORDER BY e->>'slug', ord
    ) d;
  ELSIF jsonb_typeof(p_prod->'propriedades') = 'object' THEN
    v_props := p_prod->'propriedades';
  ELSE
    v_props := '{}'::jsonb;
  END IF;

  FOR v_var IN SELECT * FROM jsonb_array_elements(p_prod->'variacoes')
  LOOP
    -- Canal 1 NOVO (asia.ajung.site): variações têm 'sku' (ex: CAD005-AZ)
    -- Canal 1 LEGADO: variações tinham 'referencia'
    v_var_ref := COALESCE(
      NULLIF(TRIM(v_var->>'sku'),        ''),
      NULLIF(TRIM(v_var->>'referencia'), '')
    );
    CONTINUE WHEN v_var_ref IS NULL;
    v_vars := v_vars + 1;

    v_content := jsonb_strip_nulls(jsonb_build_object(
      'referencia',          v_parent,
      'var_referencia',      v_var_ref,
      'nome',                p_prod->>'nome',
      'descricao',           p_prod->>'descricao',
      'preco',               v_var->>'preco',
      'imagem',              COALESCE(v_var->>'imagem', p_prod->>'imagem'),
      'galeria',             COALESCE(p_prod->'galeria', '[]'::jsonb),
      'video',               p_prod->>'video',
      'ncm',                 COALESCE(v_var->>'ncm', v_props->>'ncm', p_prod->>'ncm'),
      -- Dimensões: novo API usa objeto 'dimensoes_cm', legado usava campos soltos
      'altura',              COALESCE(p_prod->'dimensoes_cm'->>'altura',      p_prod->>'altura'),
      'largura',             COALESCE(p_prod->'dimensoes_cm'->>'largura',     p_prod->>'largura'),
      'comprimento',         COALESCE(p_prod->'dimensoes_cm'->>'comprimento', p_prod->>'comprimento'),
      -- Peso: novo API usa 'peso_kg', legado usava 'peso'
      'peso',                COALESCE(p_prod->>'peso_kg', p_prod->>'peso'),
      'status',              p_prod->>'status',
      'promocao',            p_prod->>'promocao',
      'origem_faturamento',  p_prod->>'origem_faturamento',
      'propriedades',        v_props,
      'categorias',          COALESCE(p_prod->'categorias', '{}'::jsonb),
      'tags',                COALESCE(p_prod->'tags',       '{}'::jsonb),
      'embalagem',           COALESCE(p_prod->'embalagem',  '{}'::jsonb),
      'atributos',           COALESCE(v_var->'atributos',   '{}'::jsonb),
      'var_cor_nome',        COALESCE(
                               v_var->'atributos'->'cor'->>'value',
                               v_var->'atributos'->'cor'->>'valor',
                               v_var->>'cor'
                             ),
      'var_cor_hex',         COALESCE(
                               v_var->'atributos'->'cor'->>'hexadecimal',
                               v_var->'atributos'->'cor'->>'hex',
                               v_var->>'cor_hex'
                             ),
      'var_capacidade',      v_var->>'capacidade',
      'var_volume',          v_var->>'volume'
    ));

    v_stock := jsonb_build_object(
      'qtd_estoque',       COALESCE(public.fn_safe_int(v_var->>'qtd_estoque'),       0),
      'qtd_estoque_em_sp', COALESCE(public.fn_safe_int(v_var->>'qtd_estoque_em_sp'), 0),
      'previsao_entrega',  COALESCE(v_var->'previsao_entrega', '[]'::jsonb)
    );

    -- content_hash é GENERATED COLUMN — NÃO inserir, o Postgres calcula automaticamente
    v_chash := encode(digest(v_content::text, 'sha256'), 'hex');
    v_shash := encode(digest(v_stock::text,   'sha256'), 'hex');

    INSERT INTO public.supplier_products_raw AS spr (
      supplier_id, supplier_reference, supplier_sku,
      raw_data,
      stock_data, stock_hash, stock_status, stock_synced_at,
      source_channel, source_endpoint,
      status, images_status
    ) VALUES (
      v_ASIA, v_var_ref, v_var_ref,
      v_content,
      v_stock, v_shash, 'pending'::supplier_raw_status, now(),
      'n8n_workflow', 'asia.ajung.site/api/products',
      'pending'::supplier_raw_status, 'pending'::supplier_raw_status
    )
    ON CONFLICT (supplier_id, supplier_sku) DO UPDATE SET
      raw_data           = EXCLUDED.raw_data,
      supplier_reference = EXCLUDED.supplier_reference,
      -- content_hash é GENERATED: atualiza automaticamente quando raw_data muda
      -- Status: pending só se conteúdo mudou (compara hash atual com novo esperado)
      status             = CASE WHEN spr.content_hash IS DISTINCT FROM v_chash
                                THEN 'pending'::supplier_raw_status
                                ELSE spr.status
                           END,
      stock_data         = EXCLUDED.stock_data,
      stock_hash         = EXCLUDED.stock_hash,
      stock_status       = CASE WHEN spr.stock_hash IS DISTINCT FROM EXCLUDED.stock_hash
                                THEN 'pending'::supplier_raw_status
                                ELSE spr.stock_status
                           END,
      stock_synced_at    = now(),
      source_channel     = EXCLUDED.source_channel,
      source_endpoint    = EXCLUDED.source_endpoint,
      updated_at         = now();
  END LOOP;

  RETURN jsonb_build_object('success', true, 'parent', v_parent, 'variacoes', v_vars);
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_asia_stock_fast_sync(p_skus jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_asia   uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_org    uuid := '5db5aee1-064b-4ef4-9193-345dcd8274ea';
  r        jsonb;
  v_sku    text; v_stock int; v_price numeric; v_vid uuid; v_pid uuid;
  v_seen   int := 0; v_ok int := 0; v_nao int := 0; v_erros int := 0;
  v_nq_propagados int := 0; v_vss_nq_updated int := 0;
  v_prods  uuid[] := '{}';
  v_skus_processados text[] := '{}';
  v_t0     timestamptz := clock_timestamp();
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_asia_stock_fast_sync')::bigint) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado');
  END IF;

  FOR r IN SELECT * FROM jsonb_array_elements(p_skus)
  LOOP
    BEGIN
      v_seen  := v_seen + 1;
      v_sku   := r->>'sku';
      v_stock := GREATEST(0, COALESCE(fn_safe_int(r->>'qtd_estoque'), 0));
      v_price := fn_safe_num(r->>'preco');

      IF v_sku IS NULL OR v_sku = '' THEN CONTINUE; END IF;

      SELECT pv.id, pv.product_id INTO v_vid, v_pid
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      WHERE p.supplier_id = v_asia
        AND (pv.supplier_sku = v_sku OR pv.sku = 'ASIA-' || v_sku)
        AND pv.is_active = true
      LIMIT 1;

      IF v_vid IS NULL THEN v_nao := v_nao + 1; CONTINUE; END IF;

      UPDATE product_variants
      SET stock_quantity = v_stock, updated_at = now()
      WHERE id = v_vid;

      INSERT INTO variant_supplier_sources (
        variant_id, supplier_id, quantity, cost_price,
        last_synced_at, sync_status, updated_at, organization_id
      ) VALUES (
        v_vid, v_asia, v_stock, v_price, now(), 'synced', now(), v_org
      )
      ON CONFLICT (variant_id, supplier_id) DO UPDATE SET
        quantity       = EXCLUDED.quantity,
        cost_price     = CASE WHEN EXCLUDED.cost_price > 0 THEN EXCLUDED.cost_price ELSE variant_supplier_sources.cost_price END,
        last_synced_at = now(), sync_status = 'synced', updated_at = now();

      v_ok := v_ok + 1;
      IF NOT (v_pid = ANY(v_prods)) THEN v_prods := array_append(v_prods, v_pid); END IF;
      v_skus_processados := array_append(v_skus_processados, v_sku);

    EXCEPTION WHEN OTHERS THEN v_erros := v_erros + 1;
    END;
  END LOOP;

  UPDATE products p
  SET stock_quantity = (SELECT COALESCE(SUM(pv.stock_quantity),0) FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=true),
      last_sync_at=now(), updated_at=now()
  WHERE p.id = ANY(v_prods);

  -- PASSO 4: Bronze -> VSS (sem guard -- auditavel)
  UPDATE variant_supplier_sources vss
  SET
    next_quantity_1 = fn_safe_int(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'quantidade'),
    next_date_1     = CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                      THEN LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data',10)::date ELSE NULL END,
    next_quantity_2 = fn_safe_int(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'quantidade'),
    next_date_2     = CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                      THEN LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data',10)::date ELSE NULL END,
    next_quantity_3 = fn_safe_int(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'quantidade'),
    next_date_3     = CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                      THEN LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data',10)::date ELSE NULL END,
    updated_at      = now()
  FROM supplier_products_raw spr
  WHERE vss.supplier_id=v_asia AND spr.supplier_id=v_asia
    AND (vss.supplier_sku=spr.supplier_sku OR vss.supplier_sku='ASIA-'||spr.supplier_sku)
    AND spr.supplier_sku=ANY(v_skus_processados);
  GET DIAGNOSTICS v_vss_nq_updated = ROW_COUNT;

  -- PASSO 5: Bronze -> PV GOLD com GUARD > CURRENT_DATE
  -- FIX FINAL-02: nq1/nq2/nq3 agora usam o MESMO guard de regex dos ndX.
  -- Antes, nq1 fazia LEFT(COALESCE(...,''),10)::date sem regex -> ''::date -> erro 22007 (data NULL/vazia).
  PERFORM set_config('app.bulk_import_mode','true',true);
  WITH bronze_data AS (
    SELECT spr.supplier_sku AS sku,
           -- Guard: so datas futuras e ISO-validas chegam ao Gold
           CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                 AND LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data',10)::date > CURRENT_DATE
                THEN fn_safe_int(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'quantidade') ELSE NULL END AS nq1,
           CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                 AND LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data',10)::date > CURRENT_DATE
                THEN LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->0->>'data',10)::date ELSE NULL END AS nd1,
           CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                 AND LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data',10)::date > CURRENT_DATE
                THEN fn_safe_int(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'quantidade') ELSE NULL END AS nq2,
           CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                 AND LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data',10)::date > CURRENT_DATE
                THEN LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->1->>'data',10)::date ELSE NULL END AS nd2,
           CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                 AND LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data',10)::date > CURRENT_DATE
                THEN fn_safe_int(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'quantidade') ELSE NULL END AS nq3,
           CASE WHEN COALESCE(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data','') ~ '^\d{4}-\d{2}-\d{2}'
                 AND LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data',10)::date > CURRENT_DATE
                THEN LEFT(COALESCE(spr.stock_data,spr.raw_data)->'previsao_entrega'->2->>'data',10)::date ELSE NULL END AS nd3
    FROM supplier_products_raw spr
    WHERE spr.supplier_id=v_asia AND spr.supplier_sku=ANY(v_skus_processados)
  )
  UPDATE product_variants pv
  SET next_quantity_1=b.nq1, next_date_1=b.nd1,
      next_quantity_2=b.nq2, next_date_2=b.nd2,
      next_quantity_3=b.nq3, next_date_3=b.nd3,
      updated_at=now()
  FROM bronze_data b
  WHERE (pv.supplier_sku=b.sku OR pv.supplier_sku='ASIA-'||b.sku) AND pv.is_active=true
    AND (pv.next_quantity_1 IS DISTINCT FROM b.nq1 OR pv.next_date_1 IS DISTINCT FROM b.nd1
      OR pv.next_quantity_2 IS DISTINCT FROM b.nq2 OR pv.next_date_2 IS DISTINCT FROM b.nd2
      OR pv.next_quantity_3 IS DISTINCT FROM b.nq3 OR pv.next_date_3 IS DISTINCT FROM b.nd3);
  GET DIAGNOSTICS v_nq_propagados = ROW_COUNT;

  RETURN jsonb_build_object(
    'success',true,'vistos',v_seen,'aplicados',v_ok,'nao_encontrados',v_nao,
    'produtos_recalc',array_length(v_prods,1),'erros',v_erros,
    'vss_nq_updated',v_vss_nq_updated,'pv_nq_propagados',v_nq_propagados,
    'guard_pv','datas_passadas_NAO_chegam_ao_gold_ASIA',
    'fixes',jsonb_build_array('B01a','B01b','B01c','B01d','FINAL-01-GUARD-ASIA','FINAL-02-NQ-REGEX-GUARD'),
    'segundos',round(extract(epoch FROM clock_timestamp()-v_t0)::numeric,1)
  );
END;
$function$;

DO $pos$
BEGIN
  IF md5(pg_get_functiondef('public.fn_ingest_asia_product(jsonb)'::regprocedure)) <> '4fc62f17c735f0b1e78302a1d4f72570'
     OR md5(pg_get_functiondef('public.fn_asia_stock_fast_sync(jsonb)'::regprocedure)) <> '046c321c5ffafad056a1dd9eedf86259' THEN
    RAISE EXCEPTION 'pos-check (rollback): funcao restaurada nao confere com o md5 anterior';
  END IF;
END
$pos$;
