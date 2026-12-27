-- Cenário 37 (F2.4 parte 2 do plano BSG): fn_sm_site_promote passa pela Prata do site (produtos_site_padronizacao).
--   37.1 o Ouro final é IGUAL ao da função antiga (cópia de produção de 13/12, md5 f99158b7...) numa amostra de produtos
--        Só Marcas: mesmo retorno, mesmo produto (inclui locked_fields) e mesmas propriedades (preço por faixa, caixa master,
--        vídeo, spec técnica, fotos CDN). A função antiga roda com app.write_source = 'enriquecimento'; a nova roda SEM
--        ajuste, então a igualdade também prova que a origem sai do mapa de fn_write_source_efetiva().
--   37.2 a Prata do site tem o dado (price_tiers, caixa_master, ncm_code, ipi_rate), status promoted, product_id e raw_id
--   37.3 produto sem dado autenticado: Prata criada sem os campos, nada inventado no Ouro
--   37.4 fill-only do Ouro preservado (campo preenchido não é sobrescrito; campo nulo recebe o valor)
--   37.5 idempotência: repromover não duplica a Prata nem muda o Ouro
--   37.6 raspagem sem login depois da autenticada: a Prata guarda o último valor lido e o Ouro não muda
--   37.7 ACL e segurança: sem EXECUTE para PUBLIC/anon/authenticated, service_role executa, SECURITY INVOKER, search_path
--   37.8 as exceções formais (mídia/URL) seguem direto do Bronze: as 3 propriedades de mídia chegam ao Ouro
-- Precisa da migration 20261211040000 (use APLICAR="supabase/migrations/20261211040000_f24b_sm_site_promote_pela_prata.sql").
-- Sem ela, 37.x marca SKIP. Roda em BEGIN ... ROLLBACK; o "antes" é uma cópia da função antiga criada em pg_temp.
BEGIN;
\ir _lib.sql

-- Função ANTIGA (corpo de produção em 13/12/2026, md5 f99158b7a010f9ba67e7b0b1f77076ec), só em pg_temp, para comparar.
CREATE FUNCTION pg_temp.sm_promote_antes(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_sup        uuid := '841cd690-210a-422a-908c-7676828db272';
  rec          record;
  v_product_id uuid;
  v_n_url      int := 0;
  v_n_video    int := 0;
  v_n_spec     int := 0;
  v_n_prices   int := 0;
  v_n_master   int := 0;
  v_n_fotos    int := 0;
  v_n_total    int := 0;
  v_rows       int := 0;
  v_yt_id      text;
BEGIN
  FOR rec IN
    SELECT
      spr.id                    AS spr_id,
      spr.site_data             AS sd,
      spr.raw_data->>'codigo'   AS codigo,
      spr.product_id            AS fk_product_id,
      m.site_url                AS canonical_site_url
    FROM supplier_products_raw spr
    LEFT JOIN public.sm_site_url_map m
      ON  m.supplier_id = v_sup
      AND m.codigo      = spr.raw_data->>'codigo'
    WHERE spr.supplier_id    = v_sup
      AND spr.site_status    = 'processed'
      AND spr.site_data      IS NOT NULL
      -- Repromover se site_data mudou (hash diferente) ou nunca promoveu
      AND (spr.site_promoted_at IS NULL
           OR spr.site_promoted_at < spr.site_processed_at)
    ORDER BY spr.site_processed_at
    LIMIT p_limit
  LOOP
    -- ── Lookup product_id no Gold ──────────────────────────────────────────
    -- Path 1: FK direto (quando Bronze já tem product_id populado)
    v_product_id := rec.fk_product_id;

    -- Path 2: join por supplier_reference (fallback robusto)
    IF v_product_id IS NULL THEN
      SELECT p.id INTO v_product_id
      FROM products p
      WHERE p.supplier_id        = v_sup
        AND p.supplier_reference = rec.codigo
        AND COALESCE(p.is_deleted, false) = false
      LIMIT 1;
    END IF;

    -- Path 3: join por sku_promo (ex: Bronze tem codigo=AS-01900, Gold tem sku_promo=AS-01900)
    IF v_product_id IS NULL THEN
      SELECT p.id INTO v_product_id
      FROM products p
      WHERE p.supplier_id = v_sup
        AND p.sku_promo   = rec.codigo
        AND COALESCE(p.is_deleted, false) = false
      LIMIT 1;
    END IF;

    IF v_product_id IS NULL THEN CONTINUE; END IF;

    v_n_total := v_n_total + 1;

    -- ── A. supplier_product_url ────────────────────────────────────────────
    IF rec.canonical_site_url IS NOT NULL THEN
      UPDATE products
        SET supplier_product_url = rec.canonical_site_url,
            updated_at           = now()
      WHERE id = v_product_id
        AND COALESCE(supplier_product_url,'') <> rec.canonical_site_url;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_url := v_n_url + v_rows;
    END IF;

    -- ── B. Vídeo YouTube ──────────────────────────────────────────────────
    IF rec.sd->>'video_url' IS NOT NULL THEN
      v_yt_id := substring(rec.sd->>'video_url' FROM 'v=([A-Za-z0-9_-]+)');
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'video_youtube_url', rec.sd->>'video_url', 'sm_site_scraping', v_yt_id)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value,
            raw_value      = EXCLUDED.raw_value,
            source         = EXCLUDED.source
        WHERE product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value
           OR product_properties.source = 'sm_site_scraping';
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_video := v_n_video + v_rows;
    END IF;

    -- ── C. Spec técnica ───────────────────────────────────────────────────
    IF rec.sd->>'spec_tecnica_url' IS NOT NULL THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'spec_tecnica_url', rec.sd->>'spec_tecnica_url',
              'sm_site_scraping', rec.sd->>'spec_tecnica_url')
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, source = EXCLUDED.source
        WHERE product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_spec := v_n_spec + v_rows;
    END IF;

    -- ── D. Fotos CDN extras (array → JSON em properties) ─────────────────
    IF rec.sd->'fotos_cdn' IS NOT NULL
       AND jsonb_array_length(rec.sd->'fotos_cdn') > 0 THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'fotos_cdn_sm',
              (rec.sd->'fotos_cdn')::text, 'sm_site_scraping',
              jsonb_array_length(rec.sd->'fotos_cdn')::text || ' fotos')
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, source = EXCLUDED.source
        WHERE product_properties.property_value IS DISTINCT FROM EXCLUDED.property_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_fotos := v_n_fotos + v_rows;
    END IF;

    -- ── E. Price tiers (autenticado) ─────────────────────────────────────
    IF rec.sd->'price_tiers' IS NOT NULL
       AND jsonb_array_length(rec.sd->'price_tiers') > 0 THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'price_tiers_sm',
              (rec.sd->'price_tiers')::text, 'sm_site_scraping_auth',
              (rec.sd->'price_tiers')::text)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value,
            raw_value      = EXCLUDED.raw_value,
            source         = EXCLUDED.source;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_prices := v_n_prices + v_rows;
    END IF;

    -- ── F. Caixa Master (autenticado) ─────────────────────────────────────
    IF rec.sd->'caixa_master' IS NOT NULL THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'caixa_master_sm',
              (rec.sd->'caixa_master')::text, 'sm_site_scraping',
              (rec.sd->'caixa_master')::text)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, raw_value = EXCLUDED.raw_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_master := v_n_master + v_rows;

      -- Colunas diretas em products (só se nulos)
      UPDATE products
        SET box_quantity  = COALESCE(box_quantity,
                              CASE WHEN rec.sd->'caixa_master'->>'qtd' IS NOT NULL
                                   THEN (rec.sd->'caixa_master'->>'qtd')::int END),
            box_weight_kg = COALESCE(box_weight_kg,
                              CASE WHEN rec.sd->'caixa_master'->>'peso_kg' IS NOT NULL
                                   THEN (rec.sd->'caixa_master'->>'peso_kg')::numeric END),
            updated_at    = now()
      WHERE id = v_product_id
        AND (box_quantity IS NULL OR box_weight_kg IS NULL);
    END IF;

    -- ── G. NCM / IPI ─────────────────────────────────────────────────────
    IF (rec.sd->>'ncm_site') IS NOT NULL OR (rec.sd->>'ipi_site') IS NOT NULL THEN
      UPDATE products
        SET ncm_code   = COALESCE(ncm_code, rec.sd->>'ncm_site'),
            ipi_rate   = COALESCE(ipi_rate,
                           CASE WHEN rec.sd->>'ipi_site' IS NOT NULL
                                THEN (rec.sd->>'ipi_site')::numeric END),
            updated_at = now()
      WHERE id = v_product_id
        AND (ncm_code IS NULL OR ipi_rate IS NULL);
    END IF;

    -- ── Marca como promovido ──────────────────────────────────────────────
    UPDATE supplier_products_raw
      SET site_promoted_at = now()
    WHERE id = rec.spr_id;

  END LOOP;

  RETURN jsonb_build_object(
    'produtos_processados', v_n_total,
    'urls',      v_n_url,
    'videos',    v_n_video,
    'specs',     v_n_spec,
    'fotos_cdn', v_n_fotos,
    'precos',    v_n_prices,
    'caixa_master', v_n_master,
    'ts', now()
  );
END;
$function$

;

-- Retrato do que a função toca no Ouro, sem carimbos de hora.
CREATE FUNCTION pg_temp.snap_sm(p_ids uuid[]) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'produtos', COALESCE((SELECT jsonb_agg((SELECT jsonb_object_agg(e.k, e.v) FROM jsonb_each(to_jsonb(p)) e(k, v)
                                            WHERE e.k !~ '(_at|_date)$') ORDER BY p.id)
                          FROM public.products p WHERE p.id = ANY (p_ids)), '[]'::jsonb),
    'props', COALESCE((SELECT jsonb_agg(jsonb_build_array(pp.product_id, pp.property_code, pp.property_value, pp.raw_value, pp.source)
                                        ORDER BY pp.product_id, pp.property_code)
                       FROM public.product_properties pp
                       WHERE pp.product_id = ANY (p_ids)
                         AND pp.property_code IN ('price_tiers_sm', 'caixa_master_sm', 'video_youtube_url', 'spec_tecnica_url', 'fotos_cdn_sm')), '[]'::jsonb),
    'bronze_promovido', COALESCE((SELECT jsonb_agg(r.site_promoted_at IS NOT NULL ORDER BY r.product_id)
                                  FROM public.supplier_products_raw r WHERE r.product_id = ANY (p_ids)), '[]'::jsonb));
$$;

DO $teste$
DECLARE
  v_sm   constant uuid := '841cd690-210a-422a-908c-7676828db272';
  v_ids  uuid[];
  v_a uuid; v_b uuid; v_c uuid;
  v_ref_a text; v_ref_b text; v_ref_c text;
  v_novo boolean;
  v_ret_ant jsonb; v_ret_nov jsonb; v_snap_ant jsonb; v_snap_nov jsonb; v_det text;
  v_sd_auth jsonb; v_sd_c jsonb;
  v_pa public.produtos_site_padronizacao%ROWTYPE; v_pb public.produtos_site_padronizacao%ROWTYPE; v_pc public.produtos_site_padronizacao%ROWTYPE;
  v_pr public.products%ROWTYPE; v_n int; v_snap1 jsonb; v_snap2 jsonb; v_cfg text[]; v_sec boolean;
  v_dif text;
BEGIN
  v_novo := EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'produtos_site_padronizacao' AND column_name = 'price_tiers');
  IF NOT v_novo THEN
    FOR v_dif IN SELECT unnest(ARRAY['37.1 Ouro igual ao da função antiga','37.2 Prata do site tem o dado','37.3 produto sem dado autenticado',
                                     '37.4 fill-only do Ouro preservado','37.5 idempotência','37.6 raspagem sem login mantém a Prata',
                                     '37.7 ACL e segurança','37.8 mídia segue direto do Bronze (exceção formal)']) LOOP
      PERFORM pg_temp.skip('SOMARCAS', v_dif, 'migration 20261211040000 não aplicada (sem colunas price_tiers/caixa_master na Prata do site)');
    END LOOP;
    RETURN;
  END IF;

  -- amostra: 3 produtos Só Marcas ativos com exatamente 1 linha no Bronze
  SELECT array_agg(id ORDER BY ref) INTO v_ids FROM (
    SELECT p.id, p.supplier_reference AS ref FROM public.products p
    WHERE p.supplier_id = v_sm AND p.is_active AND p.supplier_reference IS NOT NULL
      AND (SELECT count(*) FROM public.supplier_products_raw r WHERE r.product_id = p.id) = 1
      AND (SELECT r.raw_data->>'codigo' FROM public.supplier_products_raw r WHERE r.product_id = p.id) = p.supplier_reference
    ORDER BY p.supplier_reference LIMIT 3) x;
  IF v_ids IS NULL OR array_length(v_ids, 1) < 3 THEN
    PERFORM pg_temp.skip('SOMARCAS', '37.1 Ouro igual ao da função antiga', 'sem 3 produtos Só Marcas de amostra na cópia');
    RETURN;
  END IF;
  v_a := v_ids[1]; v_b := v_ids[2]; v_c := v_ids[3];
  SELECT supplier_reference INTO v_ref_a FROM public.products WHERE id = v_a;
  SELECT supplier_reference INTO v_ref_b FROM public.products WHERE id = v_b;
  SELECT supplier_reference INTO v_ref_c FROM public.products WHERE id = v_c;

  -- fixture do Ouro: A com NCM/IPI/caixa nulos (recebe), B com valores (não sobrescreve), C como está
  PERFORM set_config('app.write_source', 'pipeline', true);
  UPDATE public.products SET ncm_code = NULL, ipi_rate = NULL, box_quantity = NULL, box_weight_kg = NULL WHERE id = v_a;
  UPDATE public.products SET ncm_code = '11111111', ipi_rate = 3, box_quantity = 9, box_weight_kg = 1.5 WHERE id = v_b;
  PERFORM set_config('app.write_source', '', true);

  -- fixture do Bronze (sem disparar gatilhos, como o resto da bateria): raspagem pronta para promover
  v_sd_auth := jsonb_build_object(
    'source_url', 'https://exemplo.test/produto',
    'price_tiers', jsonb_build_array(jsonb_build_object('qtd_label', '100', 'preco_sem_ipi', 10.5, 'preco_com_ipi', 11.2),
                                     jsonb_build_object('qtd_label', '500', 'preco_sem_ipi', 9.9, 'preco_com_ipi', 10.4)),
    'caixa_master', jsonb_build_object('dims', '10x10x10', 'qtd', 50, 'peso_kg', 12.5),
    'ncm_site', '39269090', 'ipi_site', 5,
    'video_url', 'https://www.youtube.com/watch?v=abcdefghijk',
    'spec_tecnica_url', 'https://exemplo.test/spec.pdf',
    'fotos_cdn', jsonb_build_array('https://exemplo.test/1.jpg'),
    'is_authenticated', true);
  v_sd_c := jsonb_build_object('source_url', 'https://exemplo.test/c', 'video_url', 'https://www.youtube.com/watch?v=zzzzzzzzzzz',
                               'relacionados', '[]'::jsonb);
  PERFORM set_config('session_replication_role', 'replica', true);
  UPDATE public.supplier_products_raw SET site_data = v_sd_auth, site_hash = 'hash-a', site_status = 'processed',
         site_processed_at = now(), site_promoted_at = NULL WHERE product_id = v_a AND supplier_id = v_sm;
  UPDATE public.supplier_products_raw SET site_data = v_sd_auth, site_hash = 'hash-b', site_status = 'processed',
         site_processed_at = now(), site_promoted_at = NULL WHERE product_id = v_b AND supplier_id = v_sm;
  UPDATE public.supplier_products_raw SET site_data = v_sd_c, site_hash = 'hash-c', site_status = 'processed',
         site_processed_at = now(), site_promoted_at = NULL WHERE product_id = v_c AND supplier_id = v_sm;
  PERFORM set_config('session_replication_role', 'origin', true);

  -- ANTES: função antiga, num bloco que sofre rollback (a fixture continua intacta)
  BEGIN
    PERFORM set_config('app.write_source', 'enriquecimento', true);
    v_ret_ant := pg_temp.sm_promote_antes(50);
    RAISE EXCEPTION USING MESSAGE = 'snap', DETAIL = (jsonb_build_object('ret', v_ret_ant - 'ts', 'snap', pg_temp.snap_sm(v_ids)))::text;
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS v_det = PG_EXCEPTION_DETAIL;
    v_ret_ant := v_det::jsonb -> 'ret'; v_snap_ant := v_det::jsonb -> 'snap';
  END;

  -- DEPOIS: função nova, SEM ajuste de write_source, também num bloco que sofre rollback
  BEGIN
    v_ret_nov := public.fn_sm_site_promote(50);
    RAISE EXCEPTION USING MESSAGE = 'snap', DETAIL = (jsonb_build_object('ret', v_ret_nov - 'ts' - 'prata_gravadas', 'snap', pg_temp.snap_sm(v_ids)))::text;
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS v_det = PG_EXCEPTION_DETAIL;
    v_ret_nov := v_det::jsonb -> 'ret'; v_snap_nov := v_det::jsonb -> 'snap';
  END;

  v_dif := CASE WHEN v_ret_ant IS DISTINCT FROM v_ret_nov THEN 'retorno ' ELSE '' END
        || CASE WHEN (v_snap_ant->'produtos') IS DISTINCT FROM (v_snap_nov->'produtos') THEN 'produtos ' ELSE '' END
        || CASE WHEN (v_snap_ant->'props') IS DISTINCT FROM (v_snap_nov->'props') THEN 'propriedades ' ELSE '' END
        || CASE WHEN (v_snap_ant->'bronze_promovido') IS DISTINCT FROM (v_snap_nov->'bronze_promovido') THEN 'bronze ' ELSE '' END;
  PERFORM pg_temp.rpt('SOMARCAS', '37.1 Ouro igual ao da função antiga (retorno, produto com locked_fields, propriedades)', v_dif = '',
    CASE WHEN v_dif = '' THEN format('3 produtos; retorno %s', v_ret_nov) ELSE 'diferem: ' || v_dif END);

  -- promoção de verdade (não desfeita) para as demais verificações
  PERFORM public.fn_sm_site_promote(50);
  SELECT * INTO v_pa FROM public.produtos_site_padronizacao WHERE supplier_id = v_sm AND supplier_reference = v_ref_a;
  SELECT * INTO v_pb FROM public.produtos_site_padronizacao WHERE supplier_id = v_sm AND supplier_reference = v_ref_b;
  SELECT * INTO v_pc FROM public.produtos_site_padronizacao WHERE supplier_id = v_sm AND supplier_reference = v_ref_c;

  PERFORM pg_temp.rpt('SOMARCAS', '37.2 Prata do site tem preço por faixa, caixa master, NCM e IPI; promoted; vínculos',
    v_pa.price_tiers = v_sd_auth->'price_tiers' AND v_pa.caixa_master = v_sd_auth->'caixa_master'
    AND v_pa.ncm_code = '39269090' AND v_pa.ipi_rate = 5 AND v_pa.status::text = 'promoted' AND v_pa.promoted_at IS NOT NULL
    AND v_pa.product_id = v_a AND v_pa.raw_id IS NOT NULL AND v_pa.source_hash = 'hash-a'
    AND v_pb.price_tiers = v_sd_auth->'price_tiers' AND v_pb.status::text = 'promoted' AND v_pb.product_id = v_b,
    format('A: status=%s ncm=%s ipi=%s tiers=%s | B: status=%s', v_pa.status, v_pa.ncm_code, v_pa.ipi_rate,
           jsonb_array_length(COALESCE(v_pa.price_tiers, '[]')), v_pb.status));

  PERFORM pg_temp.rpt('SOMARCAS', '37.3 produto sem dado autenticado: Prata criada vazia nos campos novos, Ouro sem faixa/caixa inventadas',
    v_pc.id IS NOT NULL AND v_pc.price_tiers IS NULL AND v_pc.caixa_master IS NULL AND v_pc.ncm_code IS NULL AND v_pc.ipi_rate IS NULL
    AND v_pc.status::text = 'promoted'
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_snap_nov->'props') e
                    WHERE e->>0 = v_c::text AND e->>1 IN ('price_tiers_sm', 'caixa_master_sm')),
    format('Prata C: id=%s status=%s', v_pc.id, v_pc.status));

  -- 37.4 fill-only
  SELECT * INTO v_pr FROM public.products WHERE id = v_a;
  PERFORM pg_temp.rpt('SOMARCAS', '37.4a produto A (campos nulos) recebe NCM, IPI e caixa pela Prata',
    v_pr.ncm_code = '39269090' AND v_pr.ipi_rate = 5 AND v_pr.box_quantity = 50 AND v_pr.box_weight_kg = 12.5
    AND NOT ('ncm_code' = ANY (COALESCE(v_pr.locked_fields, '{}'))),
    format('ncm=%s ipi=%s box=%s/%s locked=%s', v_pr.ncm_code, v_pr.ipi_rate, v_pr.box_quantity, v_pr.box_weight_kg, v_pr.locked_fields));
  SELECT * INTO v_pr FROM public.products WHERE id = v_b;
  PERFORM pg_temp.rpt('SOMARCAS', '37.4b produto B (campos preenchidos) não é sobrescrito',
    v_pr.ncm_code = '11111111' AND v_pr.ipi_rate = 3 AND v_pr.box_quantity = 9 AND v_pr.box_weight_kg = 1.5,
    format('ncm=%s ipi=%s box=%s/%s', v_pr.ncm_code, v_pr.ipi_rate, v_pr.box_quantity, v_pr.box_weight_kg));

  -- 37.5 idempotência: reabre o Bronze e promove de novo
  v_snap1 := pg_temp.snap_sm(v_ids);
  PERFORM set_config('session_replication_role', 'replica', true);
  UPDATE public.supplier_products_raw SET site_promoted_at = NULL WHERE product_id = ANY (v_ids) AND supplier_id = v_sm;
  PERFORM set_config('session_replication_role', 'origin', true);
  PERFORM public.fn_sm_site_promote(50);
  v_snap2 := pg_temp.snap_sm(v_ids);
  SELECT count(*) INTO v_n FROM public.produtos_site_padronizacao WHERE supplier_id = v_sm AND supplier_reference = ANY (ARRAY[v_ref_a, v_ref_b, v_ref_c]);
  PERFORM pg_temp.rpt('SOMARCAS', '37.5 repromover: Prata continua com 1 linha por produto e o Ouro não muda', v_n = 3 AND v_snap1 = v_snap2,
    format('linhas na Prata=%s; Ouro igual=%s', v_n, v_snap1 = v_snap2));

  -- 37.6 raspagem sem login depois da autenticada
  PERFORM set_config('session_replication_role', 'replica', true);
  UPDATE public.supplier_products_raw SET site_data = v_sd_c, site_hash = 'hash-a2', site_status = 'processed',
         site_processed_at = now(), site_promoted_at = NULL WHERE product_id = v_a AND supplier_id = v_sm;
  PERFORM set_config('session_replication_role', 'origin', true);
  v_snap1 := pg_temp.snap_sm(v_ids);
  PERFORM public.fn_sm_site_promote(50);
  SELECT * INTO v_pa FROM public.produtos_site_padronizacao WHERE supplier_id = v_sm AND supplier_reference = v_ref_a;
  PERFORM pg_temp.rpt('SOMARCAS', '37.6 raspagem sem login depois da autenticada: a Prata guarda o último valor e o Ouro não perde faixa/caixa',
    v_pa.price_tiers = v_sd_auth->'price_tiers' AND v_pa.caixa_master = v_sd_auth->'caixa_master' AND v_pa.ncm_code = '39269090'
    AND v_pa.source_hash = 'hash-a2'
    AND (pg_temp.snap_sm(v_ids)->'props') @> jsonb_build_array(jsonb_build_array(v_a, 'price_tiers_sm', (v_sd_auth->'price_tiers')::text, (v_sd_auth->'price_tiers')::text, 'sm_site_scraping_auth')),
    format('hash=%s tiers=%s', v_pa.source_hash, jsonb_array_length(COALESCE(v_pa.price_tiers, '[]'))));

  -- 37.7 ACL e segurança
  SELECT p.proconfig, p.prosecdef INTO v_cfg, v_sec FROM pg_proc p WHERE p.oid = 'public.fn_sm_site_promote(integer)'::regprocedure;
  PERFORM pg_temp.rpt('SOMARCAS', '37.7 sem EXECUTE para PUBLIC/anon/authenticated; service_role executa; SECURITY INVOKER; search_path fixo',
    NOT has_function_privilege('anon', 'public.fn_sm_site_promote(integer)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.fn_sm_site_promote(integer)', 'EXECUTE')
    AND NOT EXISTS (SELECT 1 FROM pg_proc p, LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                    WHERE p.oid = 'public.fn_sm_site_promote(integer)'::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
    AND has_function_privilege('service_role', 'public.fn_sm_site_promote(integer)', 'EXECUTE')
    AND NOT v_sec AND v_cfg = ARRAY['search_path=public, extensions'],
    format('secdef=%s config=%s', v_sec, v_cfg));

  -- 37.8 mídia/URL seguem direto do Bronze: as propriedades de mídia do produto B existem no Ouro
  PERFORM pg_temp.rpt('SOMARCAS', '37.8 mídia (vídeo, spec técnica, fotos CDN) chega ao Ouro direto do Bronze (exceção formal)',
    (SELECT count(*) FROM public.product_properties WHERE product_id = v_b
       AND property_code IN ('video_youtube_url', 'spec_tecnica_url', 'fotos_cdn_sm')) = 3,
    (SELECT string_agg(property_code, ',') FROM public.product_properties WHERE product_id = v_b
       AND property_code IN ('video_youtube_url', 'spec_tecnica_url', 'fotos_cdn_sm')));
EXCEPTION WHEN OTHERS THEN
  PERFORM pg_temp.erro('SOMARCAS', '37.x erro inesperado', SQLERRM);
END
$teste$;
\ir _fim.sql
ROLLBACK;
