CREATE OR REPLACE FUNCTION public.fn_sm_site_collect(p_max integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net', 'extensions'
AS $function$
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
      v_payload := public.fn_parse_sm_site_html(v_body, rec.source_url);

      IF v_payload ? 'error' THEN
        v_err := 'parse_error:' || (v_payload->>'error');
      ELSIF (v_payload->>'codigo') IS NULL THEN
        v_err := 'pagina_nao_produto';
      -- GUARD: dado do site so entra no item cujo codigo a propria pagina declara
      ELSIF v_payload->>'codigo' <> upper(btrim(rec.codigo)) THEN
        v_err := 'codigo_diferente:' || (v_payload->>'codigo');

        INSERT INTO public.sm_site_url_map AS t
          (supplier_id, codigo, site_id, slug, source, confidence, last_verified_at)
        SELECT v_sup,
               COALESCE((SELECT b.raw_data->>'codigo' FROM public.supplier_products_raw b
                          WHERE b.supplier_id = v_sup
                            AND upper(btrim(b.raw_data->>'codigo')) = v_payload->>'codigo' LIMIT 1),
                        v_payload->>'codigo'),
               u.m[1]::int, u.m[2], 'category_scrape', 'high', now()
          FROM regexp_match(rec.source_url, '/([0-9]+)/produto/([^/?#]+)') AS u(m)
         WHERE u.m IS NOT NULL
        ON CONFLICT (supplier_id, codigo) DO UPDATE
          SET site_id = EXCLUDED.site_id, slug = EXCLUDED.slug, source = EXCLUDED.source,
              confidence = EXCLUDED.confidence, last_verified_at = EXCLUDED.last_verified_at
          WHERE t.site_id IS NULL;

        -- Endereco deduzido pelo titulo e errado: solta para o mapa do site oferecer o proximo
        UPDATE public.sm_site_url_map
           SET site_id = NULL
         WHERE supplier_id = v_sup AND codigo = rec.codigo
           AND source IN ('category_scrape', 'jina_search')
           AND site_url = rec.source_url;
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
$function$
