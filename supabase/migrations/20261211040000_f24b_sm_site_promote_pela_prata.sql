-- Migration: 20261211040000_f24b_sm_site_promote_pela_prata
-- Rollback: supabase/rollbacks/20261211040000_rollback.sql
--
-- F2.4 parte 2 do plano BSG ("atalhos Bronze -> Ouro passam pela Prata, ou excecao formal").
-- Das 18 funcoes que leem o Bronze e escrevem no Ouro sem citar a Prata, so UMA e rotina VIVA que leva dado de
-- conteudo/comercial do Bronze direto ao Ouro: fn_sm_site_promote (Só Marcas, dados do site; chamada por
-- fn_sm_site_tick, crons 276 e 264). As outras 17 sao excecao formal (midia, vinculo derivado, chave tecnica,
-- estoque operacional, kit de ficha) ou funcao sem chamador (registradas, NAO apagadas). Tabela e evidencia:
-- 19-PLANO-IMPLEMENTACAO-BSG.md, secao "F2.4 parte 2 - atalhos Bronze->Ouro (13/12)".
--
-- CAUSA: fn_sm_site_promote lia supplier_products_raw.site_data e escrevia direto no Ouro:
--   (E) price_tiers -> product_properties 'price_tiers_sm'         (dado comercial: preco por faixa)
--   (F) caixa_master -> product_properties 'caixa_master_sm' + products.box_quantity / box_weight_kg (embalagem)
--   (G) ncm_site / ipi_site -> products.ncm_code / ipi_rate         (dado fiscal/comercial)
-- Sem passar pela Prata do site (produtos_site_padronizacao), que e o modelo que a Asia ja usa em
-- fn_asia_site_promote_to_gold.
--
-- O QUE FAZ:
--   1. produtos_site_padronizacao ganha 4 colunas aditivas: price_tiers jsonb, caixa_master jsonb, ncm_code text,
--      ipi_rate numeric (ADD COLUMN IF NOT EXISTS; nenhuma coluna apagada, nenhum dado movido).
--   2. fn_sm_site_promote(int) passa a: (a) gravar a Prata do site (upsert por supplier_id + supplier_reference,
--      status standardized), (b) alimentar o Ouro (E, F, G) LENDO a Prata, (c) marcar a Prata 'promoted'.
--      Prata mantem o valor anterior quando a raspagem nova nao traz o campo (a raspagem sem login nao traz tiers
--      nem caixa master; COALESCE), entao a Prata nao perde dado que so a raspagem autenticada entrega.
--      Fica IGUAL (excecao formal, e a midia/URL nao e dado de conteudo): A supplier_product_url, B video YouTube,
--      C spec tecnica, D fotos CDN extras; a busca do product_id (FK, supplier_reference, sku_promo); o fill-only
--      (COALESCE) de box_quantity, box_weight_kg, ncm_code, ipi_rate; o criterio de repromocao do Bronze.
--      Resultado final no Ouro: o mesmo (provado em tests/sql/esteira/37_f24b_sm_site_promote_pela_prata.sql).
--   3. Retorno ganha a chave 'prata_gravadas' (as demais continuam).
--   4. ACL: REVOKE de PUBLIC/anon/authenticated, GRANT a postgres e service_role (contrato de
--      20260611125000_lockdown_pipeline_function_acls.sql; na copia o EXECUTE de authenticated/anon tinha voltado).
--      SECURITY INVOKER e search_path 'public','extensions' preservados.
--   5. write_source: nenhum set_config novo. A origem e resolvida por fn_write_source_efetiva() pela pilha de
--      chamada: fn_sm_site_promote ja esta no mapa como 'enriquecimento' (20261209160000), e o nome da funcao nao muda.
--   6. Travas do Ouro (locked_fields) e fill-only: iguais as de antes (mesmos UPDATE com COALESCE e mesmos filtros).
--
-- TRAVA DE DERIVA: md5(pg_get_functiondef) da funcao viva tem de ser o de producao medido em 13/12/2026
-- (f99158b7a010f9ba67e7b0b1f77076ec); se ja for esta versao (marca 'F2.4b'), a migration e reaplicavel.
-- NAO redefine nenhuma das funcoes reservadas a Medallion.

DO $guarda$
DECLARE
  v_def text;
  v_md5 text;
BEGIN
  SELECT pg_get_functiondef('public.fn_sm_site_promote(integer)'::regprocedure) INTO v_def;
  v_md5 := md5(v_def);
  IF v_md5 <> 'f99158b7a010f9ba67e7b0b1f77076ec' AND position('F2.4b' IN v_def) = 0 THEN
    RAISE EXCEPTION 'deriva: fn_sm_site_promote(integer) vivo tem md5 % (esperado f99158b7a010f9ba67e7b0b1f77076ec, medido em producao em 13/12/2026)', v_md5;
  END IF;
END
$guarda$;

ALTER TABLE public.produtos_site_padronizacao
  ADD COLUMN IF NOT EXISTS price_tiers  jsonb,
  ADD COLUMN IF NOT EXISTS caixa_master jsonb,
  ADD COLUMN IF NOT EXISTS ncm_code     text,
  ADD COLUMN IF NOT EXISTS ipi_rate     numeric;

COMMENT ON COLUMN public.produtos_site_padronizacao.price_tiers  IS 'F2.4b: faixas de preco da raspagem autenticada do site da Só Marcas (site_data.price_tiers). Prata do dado que fn_sm_site_promote leva ao Ouro (product_properties price_tiers_sm).';
COMMENT ON COLUMN public.produtos_site_padronizacao.caixa_master IS 'F2.4b: caixa master do site da Só Marcas (site_data.caixa_master: dims, qtd, peso_kg). Alimenta product_properties caixa_master_sm e, so se nulos, products.box_quantity/box_weight_kg.';
COMMENT ON COLUMN public.produtos_site_padronizacao.ncm_code     IS 'F2.4b: NCM lido do site da Só Marcas (site_data.ncm_site). Entra no Ouro so se products.ncm_code for nulo.';
COMMENT ON COLUMN public.produtos_site_padronizacao.ipi_rate     IS 'F2.4b: IPI (%) lido do site da Só Marcas (site_data.ipi_site). Entra no Ouro so se products.ipi_rate for nulo.';

CREATE OR REPLACE FUNCTION public.fn_sm_site_promote(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  -- F2.4b (13/12/2026): preco por faixa, caixa master, NCM e IPI passam pela Prata do site
  -- (produtos_site_padronizacao) antes de chegar ao Ouro, como a Asia em fn_asia_site_promote_to_gold.
  -- Midia/URL (A a D) continuam direto do Bronze: excecao formal (ver doc 19, F2.4 parte 2).
  v_sup        uuid := '841cd690-210a-422a-908c-7676828db272';
  rec          record;
  v_pad        public.produtos_site_padronizacao%ROWTYPE;
  v_ref        text;
  v_product_id uuid;
  v_n_url      int := 0;
  v_n_video    int := 0;
  v_n_spec     int := 0;
  v_n_prices   int := 0;
  v_n_master   int := 0;
  v_n_fotos    int := 0;
  v_n_total    int := 0;
  v_n_prata    int := 0;
  v_rows       int := 0;
  v_yt_id      text;
BEGIN
  FOR rec IN
    SELECT
      spr.id                    AS spr_id,
      spr.site_data             AS sd,
      spr.site_hash             AS site_hash,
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

    -- ── PRATA DO SITE (F2.4b): grava o que o site trouxe e que vai ao Ouro por ela ─────────────
    -- Chave da Prata = (fornecedor, referência). Sem código no Bronze, usa a referência do produto.
    v_ref := COALESCE(rec.codigo,
                      (SELECT p.supplier_reference FROM products p WHERE p.id = v_product_id),
                      rec.spr_id::text);

    INSERT INTO public.produtos_site_padronizacao AS t (
      raw_id, supplier_id, supplier_reference, product_id, source_url, source_hash,
      price_tiers, caixa_master, ncm_code, ipi_rate,
      status, standardized_at, updated_at
    ) VALUES (
      rec.spr_id, v_sup, v_ref, v_product_id, rec.sd->>'source_url', rec.site_hash,
      NULLIF(rec.sd->'price_tiers',  'null'::jsonb),
      NULLIF(rec.sd->'caixa_master', 'null'::jsonb),
      rec.sd->>'ncm_site',
      CASE WHEN rec.sd->>'ipi_site' IS NOT NULL THEN (rec.sd->>'ipi_site')::numeric END,
      'standardized'::public.produtos_padronizacao_status, now(), now()
    )
    ON CONFLICT (supplier_id, supplier_reference) DO UPDATE SET
      raw_id          = EXCLUDED.raw_id,
      product_id      = EXCLUDED.product_id,
      source_url      = COALESCE(EXCLUDED.source_url,   t.source_url),
      source_hash     = EXCLUDED.source_hash,
      -- raspagem sem login não traz faixa de preço nem caixa master: a Prata guarda o último valor lido
      price_tiers     = COALESCE(EXCLUDED.price_tiers,  t.price_tiers),
      caixa_master    = COALESCE(EXCLUDED.caixa_master, t.caixa_master),
      ncm_code        = COALESCE(EXCLUDED.ncm_code,     t.ncm_code),
      ipi_rate        = COALESCE(EXCLUDED.ipi_rate,     t.ipi_rate),
      status          = 'standardized'::public.produtos_padronizacao_status,
      standardized_at = now(),
      updated_at      = now()
    RETURNING t.* INTO v_pad;
    v_n_prata := v_n_prata + 1;

    -- ── A. supplier_product_url (exceção: mídia/URL do fornecedor, direto do Bronze) ──────────
    IF rec.canonical_site_url IS NOT NULL THEN
      UPDATE products
        SET supplier_product_url = rec.canonical_site_url,
            updated_at           = now()
      WHERE id = v_product_id
        AND COALESCE(supplier_product_url,'') <> rec.canonical_site_url;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_url := v_n_url + v_rows;
    END IF;

    -- ── B. Vídeo YouTube (exceção: mídia) ─────────────────────────────────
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

    -- ── C. Spec técnica (exceção: link para documento do fornecedor) ──────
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

    -- ── D. Fotos CDN extras (exceção: mídia; array → JSON em properties) ──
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

    -- ── E. Price tiers (autenticado) — AGORA LIDO DA PRATA ────────────────
    IF v_pad.price_tiers IS NOT NULL
       AND jsonb_typeof(v_pad.price_tiers) = 'array'
       AND jsonb_array_length(v_pad.price_tiers) > 0 THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'price_tiers_sm',
              v_pad.price_tiers::text, 'sm_site_scraping_auth',
              v_pad.price_tiers::text)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value,
            raw_value      = EXCLUDED.raw_value,
            source         = EXCLUDED.source;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_prices := v_n_prices + v_rows;
    END IF;

    -- ── F. Caixa Master (autenticado) — AGORA LIDA DA PRATA ───────────────
    IF v_pad.caixa_master IS NOT NULL THEN
      INSERT INTO product_properties (product_id, property_code, property_value, source, raw_value)
      VALUES (v_product_id, 'caixa_master_sm',
              v_pad.caixa_master::text, 'sm_site_scraping',
              v_pad.caixa_master::text)
      ON CONFLICT (product_id, property_code) DO UPDATE
        SET property_value = EXCLUDED.property_value, raw_value = EXCLUDED.raw_value;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_n_master := v_n_master + v_rows;

      -- Colunas diretas em products (só se nulos)
      UPDATE products
        SET box_quantity  = COALESCE(box_quantity,
                              CASE WHEN v_pad.caixa_master->>'qtd' IS NOT NULL
                                   THEN (v_pad.caixa_master->>'qtd')::int END),
            box_weight_kg = COALESCE(box_weight_kg,
                              CASE WHEN v_pad.caixa_master->>'peso_kg' IS NOT NULL
                                   THEN (v_pad.caixa_master->>'peso_kg')::numeric END),
            updated_at    = now()
      WHERE id = v_product_id
        AND (box_quantity IS NULL OR box_weight_kg IS NULL);
    END IF;

    -- ── G. NCM / IPI — AGORA LIDOS DA PRATA (só se nulos no Ouro) ─────────
    IF v_pad.ncm_code IS NOT NULL OR v_pad.ipi_rate IS NOT NULL THEN
      UPDATE products
        SET ncm_code   = COALESCE(ncm_code, v_pad.ncm_code),
            ipi_rate   = COALESCE(ipi_rate, v_pad.ipi_rate),
            updated_at = now()
      WHERE id = v_product_id
        AND (ncm_code IS NULL OR ipi_rate IS NULL);
    END IF;

    -- ── Prata do site promovida ───────────────────────────────────────────
    UPDATE public.produtos_site_padronizacao
      SET status      = 'promoted'::public.produtos_padronizacao_status,
          promoted_at = now(),
          updated_at  = now()
    WHERE id = v_pad.id;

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
    'prata_gravadas', v_n_prata,
    'ts', now()
  );
END;
$function$;

-- Pipeline interno: só postgres e service_role executam (contrato de 20260611125000).
REVOKE ALL ON FUNCTION public.fn_sm_site_promote(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_sm_site_promote(integer) FROM anon;
REVOKE ALL ON FUNCTION public.fn_sm_site_promote(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.fn_sm_site_promote(integer) TO postgres;
GRANT EXECUTE ON FUNCTION public.fn_sm_site_promote(integer) TO service_role;

DO $conferencia$
DECLARE
  v_def text;
  v_cfg text[];
  v_sec boolean;
  v_exec_aberto int;
BEGIN
  SELECT pg_get_functiondef(p.oid), p.proconfig, p.prosecdef
    INTO v_def, v_cfg, v_sec
    FROM pg_proc p WHERE p.oid = 'public.fn_sm_site_promote(integer)'::regprocedure;
  IF position('F2.4b' IN v_def) = 0 THEN
    RAISE EXCEPTION 'F2.4b: fn_sm_site_promote nao ficou com a marca da versao nova';
  END IF;
  IF v_sec OR v_cfg IS DISTINCT FROM ARRAY['search_path=public, extensions'] THEN
    RAISE EXCEPTION 'F2.4b: fn_sm_site_promote mudou SECURITY ou search_path (sec=%, cfg=%)', v_sec, v_cfg;
  END IF;
  SELECT count(*) INTO v_exec_aberto
    FROM pg_proc p, LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
   WHERE p.oid = 'public.fn_sm_site_promote(integer)'::regprocedure
     AND a.privilege_type = 'EXECUTE'
     AND (a.grantee = 0 OR a.grantee IN (SELECT oid FROM pg_roles WHERE rolname IN ('anon', 'authenticated')));
  IF v_exec_aberto > 0 THEN
    RAISE EXCEPTION 'F2.4b: fn_sm_site_promote ainda executavel por PUBLIC/anon/authenticated';
  END IF;
END
$conferencia$;
