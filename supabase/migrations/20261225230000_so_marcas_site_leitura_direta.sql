-- Migration: 20261225230000_so_marcas_site_leitura_direta
-- Rollback: supabase/rollbacks/20261225230000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, somente leitura):
--   A leitura do site da Só Marcas (camada site_data da Bronze) passa por um leitor pago de terceiros, que
--   responde HTTP 402 desde 31/07. Ultima leitura com sucesso: 30/07. Sao 1.250 itens parados em 'failed'
--   com 5 tentativas (que nunca mais tentam) e 99 itens novos sem endereco no site.
--
-- O QUE MUDA (fluxo Bronze -> Prata -> Ouro e horarios ficam iguais)
--   1. A pagina e lida direto do site do fornecedor, que responde 200 e cujo robots.txt permite.
--   2. fn_parse_sm_site_html le os dados estruturados da pagina (JSON-LD): codigo, fotos, video e ficha.
--   3. O codigo da pagina tem de ser o do item. Pagina de outro produto e recusada e ensina ao mapa de
--      enderecos de quem ela e.
--   4. Os enderecos novos vem do mapa do site (sitemap), relido uma vez por dia na mesma fila das categorias.
--      Um endereco que ja e de um codigo nao e oferecido a outro de mesmo titulo.
--   5. Item que esgotou as tentativas volta a tentar depois de 30 dias, sem intervencao manual.

CREATE OR REPLACE FUNCTION public.fn_parse_sm_site_html(p_html text, p_source_url text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_ld     text;
  v_sid    text := substring(p_source_url FROM '/([0-9]+)/produto/');
  v_video  text;
  v_spec   text;
  v_fotos  jsonb;
  v_relac  jsonb;
BEGIN
  -- So o bloco de produto: a pagina tambem cita codigos e fotos de outros produtos.
  SELECT m[1] INTO v_ld
    FROM regexp_matches(p_html, '<script type="application/ld\+json">(.*?)</script>', 'g') m
   WHERE m[1] ~ '"@type"\s*:\s*"Product"'
   LIMIT 1;

  IF v_ld IS NULL THEN
    RETURN jsonb_build_object('error', 'pagina_sem_produto', 'len', length(COALESCE(p_html, '')));
  END IF;

  v_video := substring(v_ld FROM 'youtube\.com/embed/([A-Za-z0-9_-]{6,15})');
  IF v_video IS NULL THEN
    v_video := substring(p_html FROM 'youtube\.com/(?:embed/|watch\?v=)([A-Za-z0-9_-]{6,15})');
  END IF;

  -- Link do botao "Especificacoes Tecnicas": o ultimo href antes do rotulo.
  v_spec := substring(
    substring(p_html FROM '^(.*)<span>\s*Especificações Técnicas') FROM '.*href=["'']([^"'']+)["'']');
  IF v_spec !~* '^https://[^\s]+\.(png|jpe?g|webp|pdf)$' THEN v_spec := NULL; END IF;

  SELECT jsonb_agg(f.url ORDER BY f.ordem) INTO v_fotos
    FROM (SELECT m[1] AS url, min(ord) AS ordem
            FROM regexp_matches(substring(v_ld FROM '"image"\s*:\s*\[(.*?)\]'), '"(https?://[^"]+)"', 'g')
                 WITH ORDINALITY AS r(m, ord)
           GROUP BY 1) f;

  SELECT jsonb_agg(jsonb_build_object('site_id', r.site_id, 'slug', r.slug) ORDER BY r.site_id) INTO v_relac
    FROM (SELECT DISTINCT ON (m[1]) m[1]::int AS site_id, m[2] AS slug
            FROM regexp_matches(p_html, 'href=["''](?:https://www\.somarcas\.com\.br)?/([0-9]{1,9})/produto/([a-z0-9][a-z0-9-]+)', 'g') m
           WHERE m[1] IS DISTINCT FROM v_sid
           ORDER BY m[1]) r;

  RETURN jsonb_strip_nulls(jsonb_build_object(
    'codigo',           NULLIF(upper(btrim(substring(v_ld FROM '"sku"\s*:\s*"([^"]*)"'))), ''),
    'video_url',        'https://www.youtube.com/watch?v=' || v_video,
    'spec_tecnica_url', v_spec,
    'fotos_cdn',        v_fotos,
    'relacionados',     v_relac,
    'is_authenticated', false,
    'source_url',       p_source_url,
    'scraped_at',       now()
  ));
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_parse_sm_site_html(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_parse_sm_site_html(text, text) TO service_role;

DO $mig$
DECLARE
  -- funcao, md5 esperado do corpo vivo
  c_alvo constant text[][] := ARRAY[
    ['public.fn_sm_site_enqueue(integer,integer,text,boolean)', '1ece691e27ca20235abb687136384b8e'],
    ['public.fn_sm_site_collect(integer)',                      '073be32d9f823752d2f229e46d97b6dd'],
    ['public.fn_sm_category_enqueue(integer,text)',             'd56b318b0ef4b1ab43c91002e62f675a'],
    ['public.fn_sm_url_map_from_site_urls(jsonb)',              '62543c65867ea5496b157f22bb293453']
  ];
  -- funcao, trecho (tem de aparecer uma unica vez), substituto
  c_troca constant text[][] := ARRAY[
    -- 1. leitura direta da pagina do produto
    [c_alvo[1][1], $a$      url                  := 'https://r.jina.ai/' || rec.site_url,
      headers              := v_headers,$a$, $b$      url                  := rec.site_url,
      headers              := jsonb_build_object('Accept', 'text/html', 'User-Agent', 'PromoGifts-catalogo/1.0'),$b$],
    [c_alvo[1][1], $a$    v_endpoint := 'r.jina.ai/somarcas.com.br[auth]';$a$, $b$    v_endpoint := 'somarcas.com.br/produto';$b$],
    [c_alvo[1][1], $a$    v_endpoint := 'r.jina.ai/somarcas.com.br[public]';$a$, $b$    v_endpoint := 'somarcas.com.br/produto';$b$],
    [c_alvo[1][1], $a$COALESCE(spr.site_attempts, 0) < 5)$a$, $b$COALESCE(spr.site_attempts, 0) < 5)
         -- esgotou as tentativas ou foi pulado: nova chance a cada 30 dias
         OR (spr.site_status IN ('failed', 'skipped')
             AND COALESCE(spr.site_enqueued_at, '2000-01-01'::timestamptz) < now() - interval '30 days')$b$],
    -- 2. e 3. dados estruturados e conferencia do codigo
    [c_alvo[2][1], $a$public.fn_parse_sm_site_markdown(v_body, rec.source_url)$a$, $b$public.fn_parse_sm_site_html(v_body, rec.source_url)$b$],
    [c_alvo[2][1], $a$      -- Aceitar se há pelo menos fotos CDN OU relacionados (sem exigir codigo)
      ELSIF (v_payload->'fotos_cdn') IS NULL
         AND (v_payload->'relacionados') IS NULL
         AND (v_payload->>'video_url') IS NULL THEN
        v_err := 'pagina_nao_produto';$a$, $b$      ELSIF (v_payload->>'codigo') IS NULL THEN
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
           AND site_url = rec.source_url;$b$],
    -- 4. mapa do site na fila das categorias
    [c_alvo[3][1], $a$      url                  := 'https://r.jina.ai/' || rec.site_url,
      headers              := v_headers,$a$, $b$      url                  := CASE rec.slug
                                WHEN 'sitemap-xml' THEN 'https://www.somarcas.com.br/STMP_NEW/nsitemap.xml'
                                ELSE rec.site_url END,
      headers              := jsonb_build_object('User-Agent', 'PromoGifts-catalogo/1.0'),$b$],
    [c_alvo[3][1], $a$  -- Enfileira apenas categorias COM site_url (não usa Jina Search)$a$, $b$  -- O mapa do site e relido uma vez por dia: e dele que saem os enderecos dos produtos novos
  UPDATE sm_category_pages
     SET status = 'pending', attempts = 0, fetch_req_id = NULL
   WHERE slug = 'sitemap-xml'
     AND status IN ('done', 'failed')
     AND updated_at < now() - interval '20 hours';

  -- Enfileira apenas categorias COM site_url (não usa Jina Search)$b$],
    [c_alvo[4][1], $a$    WHERE (u->>'site_id')::int > 0 AND u->>'slug' IS NOT NULL
    ORDER BY u->>'slug', (u->>'site_id')::int DESC
  )
  INSERT INTO$a$, $b$    WHERE (u->>'site_id')::int > 0 AND u->>'slug' IS NOT NULL
      -- endereco que ja e de um codigo nao e oferecido a outro de mesmo titulo
      AND NOT EXISTS (SELECT 1 FROM public.sm_site_url_map t
                       WHERE t.supplier_id = v_sup AND t.site_id = (u->>'site_id')::int)
    ORDER BY u->>'slug', (u->>'site_id')::int DESC
  )
  INSERT INTO$b$]
  ];
  v_def text;
  i integer;
  j integer;
BEGIN
  FOR i IN 1 .. array_length(c_alvo, 1) LOOP
    IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = c_alvo[i][1]::regprocedure) IS DISTINCT FROM c_alvo[i][2] THEN
      RAISE EXCEPTION 'deriva: % vivo difere do esperado', c_alvo[i][1];
    END IF;
    v_def := pg_get_functiondef(c_alvo[i][1]::regprocedure);
    FOR j IN 1 .. array_length(c_troca, 1) LOOP
      CONTINUE WHEN c_troca[j][1] <> c_alvo[i][1];
      IF length(v_def) - length(replace(v_def, c_troca[j][2], '')) <> length(c_troca[j][2]) THEN
        RAISE EXCEPTION '%: trecho % fora do numero esperado de ocorrencias', c_alvo[i][1], j;
      END IF;
      v_def := replace(v_def, c_troca[j][2], c_troca[j][3]);
    END LOOP;
    EXECUTE v_def;
  END LOOP;
END
$mig$;

-- category_id 0: site_url e coluna gerada e a fila exige que ela exista; o endereco real esta na rotina.
INSERT INTO public.sm_category_pages (name, slug, category_id, status)
VALUES ('Mapa do site (sitemap)', 'sitemap-xml', 0, 'pending')
ON CONFLICT (slug) DO NOTHING;
