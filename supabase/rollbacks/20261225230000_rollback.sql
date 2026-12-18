-- Rollback: 20261225230000_so_marcas_site_leitura_direta
-- Volta as quatro rotinas ao texto anterior. O que ja foi lido do site fica na Bronze: nada e apagado.
-- A linha do mapa do site sai da fila ('done'); sem a rotina nova ela nao volta a ser lida.

CREATE OR REPLACE FUNCTION "public"."fn_sm_site_enqueue"("p_limit" integer DEFAULT 5, "p_stale_days" integer DEFAULT 7, "p_jina_key" "text" DEFAULT NULL::"text", "p_with_auth" boolean DEFAULT false) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'vault', 'extensions', 'net'
    AS $$
DECLARE
  v_sup       uuid := '841cd690-210a-422a-908c-7676828db272';
  rec         record;
  v_req       bigint;
  v_n         int    := 0;
  v_jina_key  text   := p_jina_key;
  v_sm_cookie text;
  v_headers   jsonb;
  v_endpoint  text;
BEGIN

  -- 1. Vault: Jina API key
  IF v_jina_key IS NULL OR v_jina_key = '' THEN
    BEGIN
      SELECT decrypted_secret INTO v_jina_key
      FROM vault.decrypted_secrets WHERE name = 'jina_api_key' LIMIT 1;
      IF v_jina_key LIKE '__PLACEHOLDER%' THEN v_jina_key := NULL; END IF;
    EXCEPTION WHEN OTHERS THEN v_jina_key := NULL;
    END;
  END IF;

  -- 2. Vault: cookie SM (só se auth)
  IF p_with_auth THEN
    BEGIN
      SELECT decrypted_secret INTO v_sm_cookie
      FROM vault.decrypted_secrets WHERE name = 'sm_session_cookie' LIMIT 1;
      IF v_sm_cookie LIKE '__PLACEHOLDER%' THEN v_sm_cookie := NULL; END IF;
    EXCEPTION WHEN OTHERS THEN v_sm_cookie := NULL;
    END;
  END IF;

  -- 3. Watchdog: liberta 'processing' travado > 45 min
  UPDATE supplier_products_raw
    SET site_status = 'pending', site_fetch_req_id = NULL
  WHERE supplier_id = v_sup
    AND site_status = 'processing'
    AND COALESCE(site_enqueued_at, now() - interval '2 hours')
        < now() - interval '45 minutes';

  -- 4. Headers Jina
  v_headers := jsonb_build_object('Accept', 'text/markdown');
  IF v_jina_key IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('Authorization', 'Bearer ' || v_jina_key);
  END IF;
  IF v_sm_cookie IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('X-Set-Cookie', v_sm_cookie);
  END IF;

  -- Label do endpoint para rastreabilidade
  IF p_with_auth AND v_sm_cookie IS NOT NULL THEN
    v_endpoint := 'r.jina.ai/somarcas.com.br[auth]';
  ELSE
    v_endpoint := 'r.jina.ai/somarcas.com.br[public]';
  END IF;

  -- 5. Iterar produtos elegíveis (têm site_id no URL map)
  FOR rec IN
    SELECT
      spr.id                  AS spr_id,
      spr.raw_data->>'codigo' AS codigo,
      m.site_url
    FROM supplier_products_raw spr
    JOIN public.sm_site_url_map m
      ON  m.supplier_id = v_sup
      AND m.codigo      = spr.raw_data->>'codigo'
    WHERE spr.supplier_id = v_sup
      AND m.site_id       IS NOT NULL
      AND m.site_url      IS NOT NULL
      AND spr.site_status <> 'processing'
      AND (
            spr.site_status = 'pending'
         OR (spr.site_status = 'failed'    AND COALESCE(spr.site_attempts, 0) < 5)
         OR (spr.site_status = 'processed'
             AND COALESCE(spr.site_scraped_at, '2000-01-01'::timestamptz)
                 < now() - make_interval(days => p_stale_days))
      )
    ORDER BY
      CASE spr.site_status WHEN 'pending' THEN 1 WHEN 'processed' THEN 2 ELSE 3 END,
      COALESCE(spr.site_scraped_at, '2000-01-01'::timestamptz)
    LIMIT p_limit
  LOOP
    -- Disparo assíncrono via pg_net
    SELECT net.http_get(
      url                  := 'https://r.jina.ai/' || rec.site_url,
      headers              := v_headers,
      timeout_milliseconds := 55000
    ) INTO v_req;

    UPDATE supplier_products_raw
      SET site_status       = 'processing',
          site_fetch_req_id = v_req,
          site_source_url   = rec.site_url,
          site_enqueued_at  = now(),
          source_channel    = 'site_scraping',
          source_endpoint   = v_endpoint
    WHERE id = rec.spr_id;

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."fn_sm_site_collect"("p_max" integer DEFAULT 20) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'net', 'extensions'
    AS $$
DECLARE
  v_sup         uuid := '841cd690-210a-422a-908c-7676828db272';
  rec           record;
  v_sc          int;
  v_body        text;
  v_payload     jsonb;
  v_hash        text;
  v_err         text;
  v_ok          int  := 0;
  v_fail        int  := 0;
  v_wait        int  := 0;
  v_new_urls    int  := 0;
  v_rows        int  := 0;
  v_rel         jsonb;
  v_rel_item    jsonb;
  v_rel_codigo  text;
  v_rel_sid     int;
  v_rel_slug    text;
  -- Acumulador de (site_id, slug) sem codigo → slug-match batch
  v_no_codigo   jsonb := '[]'::jsonb;
  v_slug_result jsonb;
BEGIN

  FOR rec IN
    SELECT spr.id                   AS spr_id,
           spr.site_fetch_req_id    AS req_id,
           spr.site_source_url      AS source_url,
           spr.raw_data->>'codigo'  AS codigo
    FROM   supplier_products_raw spr
    WHERE  spr.supplier_id  = v_sup
      AND  spr.site_status  = 'processing'
      AND  spr.site_fetch_req_id IS NOT NULL
    LIMIT  p_max
  LOOP
    SELECT status_code, content
    INTO   v_sc, v_body
    FROM   net._http_response
    WHERE  id = rec.req_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_err := NULL;

    -- Validação de qualidade mínima
    IF v_sc <> 200 THEN
      v_err := 'HTTP ' || COALESCE(v_sc::text, '?');
    ELSIF length(COALESCE(v_body,'')) < 500 THEN
      v_err := 'resposta_curta len=' || length(COALESCE(v_body,''));
    ELSIF position('Just a moment' IN v_body) > 0
       OR position('Enable JavaScript' IN v_body) > 0 THEN
      v_err := 'cloudflare_challenge';
    ELSE
      v_payload := public.fn_parse_sm_site_markdown(v_body, rec.source_url);

      IF v_payload ? 'error' THEN
        v_err := 'parse_error:' || (v_payload->>'error');
      -- Aceitar se há pelo menos fotos CDN OU relacionados (sem exigir codigo)
      ELSIF (v_payload->'fotos_cdn') IS NULL
         AND (v_payload->'relacionados') IS NULL
         AND (v_payload->>'video_url') IS NULL THEN
        v_err := 'pagina_nao_produto';
      END IF;
    END IF;

    IF v_err IS NULL THEN
      v_hash := encode(extensions.digest(v_payload::text, 'sha256'), 'hex');

      UPDATE supplier_products_raw
        SET site_data         = v_payload,
            site_hash         = v_hash,
            site_status       = 'processed',
            site_scraped_at   = now(),
            site_processed_at = now(),
            site_last_error   = NULL,
            site_fetch_req_id = NULL
      WHERE id = rec.spr_id;

      v_ok := v_ok + 1;

      -- ── Expande URL map com relacionados ───────────────────────────────
      v_rel := v_payload->'relacionados';
      IF v_rel IS NOT NULL AND jsonb_array_length(v_rel) > 0 THEN
        FOR v_rel_item IN SELECT * FROM jsonb_array_elements(v_rel) LOOP
          v_rel_sid   := (v_rel_item->>'site_id')::int;
          v_rel_slug  := v_rel_item->>'slug';
          v_rel_codigo:= v_rel_item->>'codigo';  -- pode ser NULL

          CONTINUE WHEN v_rel_sid IS NULL OR v_rel_slug IS NULL;

          IF v_rel_codigo IS NOT NULL THEN
            -- Path A: codigo conhecido → INSERT direto
            INSERT INTO public.sm_site_url_map
              (supplier_id, codigo, site_id, slug, source, confidence, last_verified_at)
            VALUES
              (v_sup, v_rel_codigo, v_rel_sid, v_rel_slug,
               'related_products', 'high', now())
            ON CONFLICT (supplier_id, codigo) DO UPDATE
              SET site_id          = EXCLUDED.site_id,
                  slug             = EXCLUDED.slug,
                  source           = EXCLUDED.source,
                  confidence       = EXCLUDED.confidence,
                  last_verified_at = EXCLUDED.last_verified_at
              WHERE sm_site_url_map.site_id IS DISTINCT FROM EXCLUDED.site_id;

            GET DIAGNOSTICS v_rows = ROW_COUNT;
            v_new_urls := v_new_urls + v_rows;
          ELSE
            -- Path B: sem codigo → acumula para slug-match em batch
            v_no_codigo := v_no_codigo || jsonb_build_object(
              'site_id', v_rel_sid, 'slug', v_rel_slug
            );
          END IF;
        END LOOP;
      END IF;

    ELSE
      UPDATE supplier_products_raw
        SET site_status       = 'failed',
            site_attempts     = COALESCE(site_attempts, 0) + 1,
            site_last_error   = v_err,
            site_fetch_req_id = NULL
      WHERE id = rec.spr_id;

      v_fail := v_fail + 1;
    END IF;

    DELETE FROM net._http_response WHERE id = rec.req_id;

  END LOOP;

  -- ── Batch slug-match para relacionados sem codigo ──────────────────────
  IF jsonb_array_length(v_no_codigo) > 0 THEN
    v_slug_result := public.fn_sm_url_map_from_site_urls(v_no_codigo);
    v_new_urls := v_new_urls + COALESCE((v_slug_result->>'resolved')::int, 0);
  END IF;

  RETURN jsonb_build_object(
    'ok',              v_ok,
    'fail',            v_fail,
    'aguardando',      v_wait,
    'new_url_map',     v_new_urls,
    'slug_matched',    COALESCE((v_slug_result->>'resolved')::int, 0),
    'slug_unmatched',  COALESCE((v_slug_result->>'unmatched')::int, 0),
    'ts',              now()
  );
END;
$$;

CREATE OR REPLACE FUNCTION "public"."fn_sm_category_enqueue"("p_limit" integer DEFAULT 3, "p_jina_key" "text" DEFAULT NULL::"text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'vault', 'net'
    AS $$
DECLARE
  v_jina_key text := p_jina_key;
  v_headers  jsonb;
  rec        record;
  v_req      bigint;
  v_n        int  := 0;
BEGIN
  -- Vault: Jina API key
  IF v_jina_key IS NULL THEN
    BEGIN
      SELECT decrypted_secret INTO v_jina_key
      FROM vault.decrypted_secrets WHERE name='jina_api_key' LIMIT 1;
      IF v_jina_key LIKE '__PLACEHOLDER%' THEN v_jina_key := NULL; END IF;
    EXCEPTION WHEN OTHERS THEN v_jina_key := NULL;
    END;
  END IF;

  -- Markdown: menor que HTML, mesmo padrão de URL para extração
  v_headers := jsonb_build_object('Accept', 'text/markdown');
  IF v_jina_key IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('Authorization', 'Bearer ' || v_jina_key);
  END IF;

  -- Watchdog: liberta processing > 60 min
  UPDATE sm_category_pages
    SET status='pending', fetch_req_id=NULL
  WHERE status = 'processing'
    AND COALESCE(updated_at, created_at) < now() - interval '60 minutes';

  -- Enfileira apenas categorias COM site_url (não usa Jina Search)
  FOR rec IN
    SELECT id, name, slug, category_id, site_url
    FROM sm_category_pages
    WHERE status IN ('pending')
      AND site_url IS NOT NULL       -- garante que NUNCA usa Search
      AND attempts < 5
    ORDER BY attempts, created_at
    LIMIT p_limit
  LOOP
    SELECT net.http_get(
      url                  := 'https://r.jina.ai/' || rec.site_url,
      headers              := v_headers,
      timeout_milliseconds := 55000
    ) INTO v_req;

    UPDATE sm_category_pages
      SET status       = 'processing',
          fetch_req_id = v_req,
          attempts     = attempts + 1,
          updated_at   = now()
    WHERE id = rec.id;

    v_n := v_n + 1;
  END LOOP;

  RETURN v_n;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."fn_sm_url_map_from_site_urls"("p_urls" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_sup       uuid := '841cd690-210a-422a-908c-7676828db272';
  v_resolved  int  := 0;
  v_unmatched int  := 0;
  v_total     int  := 0;
BEGIN
  SELECT count(*) INTO v_total
  FROM jsonb_array_elements(p_urls) u
  WHERE (u->>'site_id')::int > 0 AND u->>'slug' IS NOT NULL;

  IF v_total = 0 THEN
    RETURN jsonb_build_object('input_total',0,'resolved',0,'unmatched',0,'coverage_pct',0);
  END IF;

  WITH inc AS (
    SELECT DISTINCT ON (u->>'slug')
      (u->>'site_id')::int AS site_id,
      u->>'slug'           AS slug
    FROM jsonb_array_elements(p_urls) u
    WHERE (u->>'site_id')::int > 0 AND u->>'slug' IS NOT NULL
    ORDER BY u->>'slug', (u->>'site_id')::int DESC
  )
  INSERT INTO public.sm_site_url_map
    (supplier_id, codigo, site_id, slug, source, confidence, last_verified_at)
  SELECT DISTINCT ON (spr.raw_data->>'codigo')
    v_sup,
    spr.raw_data->>'codigo',
    i.site_id,
    i.slug,
    'category_scrape',
    CASE WHEN count(spr.id) OVER (PARTITION BY i.slug) > 1
         THEN 'medium' ELSE 'high' END,
    now()
  FROM inc i
  JOIN supplier_products_raw spr
    ON spr.supplier_id = v_sup
    AND public.fn_slugify(spr.raw_data->>'titulo') = i.slug
  ORDER BY spr.raw_data->>'codigo', i.site_id DESC
  ON CONFLICT (supplier_id, codigo) DO UPDATE
    SET site_id          = EXCLUDED.site_id,
        slug             = EXCLUDED.slug,
        source           = EXCLUDED.source,
        confidence       = EXCLUDED.confidence,
        last_verified_at = EXCLUDED.last_verified_at
    -- BUG FIX 10: só atualiza se ainda não tem site_id (bronze_seed)
    -- Não sobrescreve fontes confiáveis (produtos_similares, related_products)
    WHERE sm_site_url_map.site_id IS NULL;

  GET DIAGNOSTICS v_resolved = ROW_COUNT;

  SELECT count(*) INTO v_unmatched
  FROM (
    SELECT DISTINCT ON (u->>'slug') u->>'slug' AS slug
    FROM jsonb_array_elements(p_urls) u
    WHERE (u->>'site_id')::int > 0 AND u->>'slug' IS NOT NULL
    ORDER BY u->>'slug', (u->>'site_id')::int DESC
  ) inc2
  WHERE NOT EXISTS (
    SELECT 1 FROM supplier_products_raw spr
    WHERE spr.supplier_id = v_sup
      AND public.fn_slugify(spr.raw_data->>'titulo') = inc2.slug
  );

  RETURN jsonb_build_object(
    'input_total',  v_total,
    'resolved',     v_resolved,
    'unmatched',    v_unmatched,
    'coverage_pct', (SELECT round(100.0 *
      (SELECT count(*) FROM sm_site_url_map WHERE supplier_id=v_sup AND site_id IS NOT NULL) /
      NULLIF((SELECT count(*) FROM supplier_products_raw WHERE supplier_id=v_sup), 0), 1))
  );
END;
$$;

DROP FUNCTION IF EXISTS public.fn_parse_sm_site_html(text, text);

UPDATE public.sm_category_pages SET status = 'done', fetch_req_id = NULL WHERE slug = 'sitemap-xml';
