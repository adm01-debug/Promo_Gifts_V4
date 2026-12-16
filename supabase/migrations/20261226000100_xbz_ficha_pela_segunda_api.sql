-- Migration: 20261226000100_xbz_ficha_pela_segunda_api
-- Rollback: supabase/rollbacks/20261226000100_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, somente leitura):
--   A ficha da XBZ (camada site_data da Bronze) vinha da leitura do site por um leitor pago, que responde
--   HTTP 402 desde 31/07: 10.063 itens parados. O robots.txt da XBZ nao permite leitura direta.
--   A segunda API da XBZ ja entrega a mesma ficha (siteIntegracao) na chamada diaria, e o fluxo a descarta.
--   Comparados 2.374 produtos: mais de 98% dos valores iguais, e 1.140 produtos que o site nunca leu.
--   Ha 606 produtos ativos sem peso; a ficha preenche 363.
--
-- O QUE MUDA
--   1. fn_xbz_ingest_ficha_api(p_itens): grava a ficha em site_data JUNTANDO com o que ja existe. Imagens,
--      categorias, relacionados e PDF lidos do site ficam. Depois toca na Prata so onde falta dado: o gatilho
--      trg_xbz_enrich_from_site completa e a esteira promove. Valor ja preenchido nao e trocado.
--   2. fn_xbz_site_tick deixa de chamar o leitor pago e promove ate 300 produtos por rodada.
--   3. fn_site_promote_to_gold so sugere categoria para produto que nao tem nenhuma: quem decide e a Prata.

CREATE OR REPLACE FUNCTION public.fn_xbz_ingest_ficha_api(p_itens jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $fn$
DECLARE
  c_sup constant uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  c_num constant text := '[0-9]+(?:[.,][0-9]+)?';
  v_recebidos integer;
  v_linhas    integer;
  v_prata     integer;
  v_codigos   text[];
BEGIN
  IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'p_itens deve ser uma lista';
  END IF;

  CREATE TEMP TABLE _ficha ON COMMIT DROP AS
  WITH i AS (
    SELECT DISTINCT ON (btrim(x ->> 'codigo')) btrim(x ->> 'codigo') AS codigo, x
      FROM jsonb_array_elements(p_itens) x
     WHERE btrim(COALESCE(x ->> 'codigo', '')) <> '' AND btrim(COALESCE(x ->> 'nome', '')) <> ''
     ORDER BY btrim(x ->> 'codigo')
  ), n AS (
    SELECT i.codigo, i.x,
           NULLIF(replace(substring(x ->> 'peso'            FROM c_num), ',', '.')::numeric, 0) AS peso,
           NULLIF(replace(substring(x ->> 'altura'          FROM c_num), ',', '.')::numeric, 0) AS altura,
           NULLIF(replace(substring(x ->> 'largura'         FROM c_num), ',', '.')::numeric, 0) AS largura,
           NULLIF(replace(substring(x ->> 'profundidade'    FROM c_num), ',', '.')::numeric, 0) AS profundidade,
           NULLIF(replace(substring(x ->> 'diametro'        FROM c_num), ',', '.')::numeric, 0) AS diametro,
           NULLIF(replace(substring(x ->> 'circunferencia'  FROM c_num), ',', '.')::numeric, 0) AS circunferencia,
           NULLIF(btrim(x ->> 'gravacaoMedida'), '') AS gravacao,
           substring(x ->> 'videoUrl' FROM '(?:v=|youtu\.be/|embed/|shorts/)([A-Za-z0-9_-]{11})') AS video
      FROM i
  )
  SELECT codigo,
         jsonb_strip_nulls(jsonb_build_object(
           'codigo', codigo,
           'nome', btrim(x ->> 'nome'),
           'descricao', NULLIF(btrim(x ->> 'descricao'), ''),
           'modo_de_uso', NULLIF(btrim(x ->> 'modoDeUso'), ''),
           'peso_g', round(peso)::integer)) AS simples,
         jsonb_strip_nulls(jsonb_build_object(
           'altura_cm', altura, 'largura_cm', largura, 'profundidade_cm', profundidade,
           'diametro_cm', diametro, 'circunferencia_cm', circunferencia)) AS dimensoes,
         -- caneta com mais de 30 cm e virgula perdida pelo fornecedor (141 no lugar de 14,1): a medida nao entra
         COALESCE(x ->> 'nome' ~* 'caneta|l[aá]pis' AND x ->> 'nome' !~* 'kit|conjunto|porta' AND altura > 30, false) AS altura_errada,
         CASE WHEN gravacao IS NOT NULL THEN jsonb_strip_nulls(jsonb_build_object(
           'medida_texto', gravacao,
           'comprimento_cm', replace(substring(gravacao FROM '^(' || c_num || ')'), ',', '.')::numeric,
           'largura_cm', replace(substring(gravacao FROM '[xX]\s*(' || c_num || ')'), ',', '.')::numeric,
           'local', NULLIF(btrim(substring(gravacao FROM '\(([^)]+)\)')), ''))) END AS gravacao,
         CASE WHEN video IS NOT NULL THEN jsonb_build_object(
           'indicador', true, 'plataforma', 'youtube', 'embed_id', video,
           'embed_url', 'https://www.youtube.com/embed/' || video,
           'watch_url', 'https://www.youtube.com/watch?v=' || video) END AS video,
         NULLIF(btrim(x ->> 'url'), '') AS url
    FROM n;

  SELECT count(*), array_agg(codigo) INTO v_recebidos, v_codigos FROM _ficha;

  WITH alvo AS (
    SELECT r.id, r.site_data AS antigo,
           COALESCE(r.site_data, '{}'::jsonb) || f.simples
           || jsonb_build_object(
                'url',       COALESCE(r.site_data ->> 'url', f.url, ''),
                'dimensoes', (COALESCE(r.site_data -> 'dimensoes', '{}'::jsonb) || f.dimensoes)
                             - CASE WHEN f.altura_errada THEN ARRAY['altura_cm', 'largura_cm'] ELSE ARRAY[]::text[] END,
                'gravacao',  COALESCE(f.gravacao, r.site_data -> 'gravacao', '{}'::jsonb),
                'video',     COALESCE(f.video, r.site_data -> 'video', '{"indicador": false}'::jsonb),
                '_meta',     jsonb_build_object('scraper_version', 'api-1.0', 'fonte', 'mxbzConsultaEstoque.siteIntegracao')) AS novo
      FROM public.supplier_products_raw r
      JOIN _ficha f ON f.codigo = btrim(r.raw_data ->> 'CodigoAmigavel')
     WHERE r.supplier_id = c_sup
  )
  UPDATE public.supplier_products_raw r
     SET site_data = a.novo,
         site_hash = encode(extensions.digest((a.novo - '_meta')::text, 'sha256'), 'hex'),
         site_status = 'processed',
         site_scraped_at = now(),
         site_processed_at = now(),
         site_attempts = 0,
         site_last_error = NULL,
         site_fetch_req_id = NULL
    FROM alvo a
   WHERE r.id = a.id
     AND (r.site_status <> 'processed' OR a.antigo IS DISTINCT FROM a.novo);
  GET DIAGNOSTICS v_linhas = ROW_COUNT;

  -- A Prata so e tocada onde falta dado. O SET repete o proprio valor: quem preenche e o gatilho
  -- trg_xbz_enrich_from_site, e a reabertura para a Ouro fica com trg_zz_pad_f23_valida_e_reabre.
  UPDATE public.produtos_padronizacao p
     SET weight_g = p.weight_g
    FROM _ficha f
   WHERE p.supplier_id = c_sup
     AND p.supplier_reference = f.codigo
     AND ((COALESCE(p.weight_g, 0) = 0         AND f.simples ? 'peso_g')
       OR (COALESCE(p.height_cm, 0) = 0        AND f.dimensoes ? 'altura_cm' AND NOT f.altura_errada)
       OR (COALESCE(p.width_cm, 0) = 0         AND f.dimensoes ? 'largura_cm')
       OR (p.length_cm IS NULL                 AND f.dimensoes ? 'profundidade_cm')
       OR (p.circumference_cm IS NULL          AND f.dimensoes ? 'circunferencia_cm')
       OR (p.description IS NULL               AND f.simples ? 'descricao')
       OR (p.engraving_type IS NULL            AND f.gravacao IS NOT NULL));
  GET DIAGNOSTICS v_prata = ROW_COUNT;

  DROP TABLE IF EXISTS _ficha;
  RETURN jsonb_build_object('recebidos', v_recebidos, 'linhas_bronze', v_linhas, 'prata_completada', v_prata, 'ts', now());
END;
$fn$;

COMMENT ON FUNCTION public.fn_xbz_ingest_ficha_api(jsonb) IS
  'Grava na Bronze (site_data) a ficha que a segunda API da XBZ entrega, juntando com o que o site ja trouxe. Chamador: n8n XBZ - GESTAO DE PRODUTOS, em lotes.';
REVOKE ALL ON FUNCTION public.fn_xbz_ingest_ficha_api(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_xbz_ingest_ficha_api(jsonb) TO service_role;

DO $mig$
DECLARE
  c_alvo constant text[][] := ARRAY[
    ['public.fn_xbz_site_tick(integer,integer,integer,text)', '5ac22a423e484e80ab8abb57ad45caad'],
    ['public.fn_site_promote_to_gold(uuid,integer,boolean)',  'a55bdc2df64000b13744bac2f227a261']
  ];
  -- funcao, trecho (tem de aparecer uma unica vez), substituto
  c_troca constant text[][] := ARRAY[
    [c_alvo[1][1], $a$  v_coll   := public.fn_xbz_site_collect(p_collect);                    -- 1. coleta HTML
  v_enq    := public.fn_xbz_site_enqueue(p_enqueue, p_stale_days, p_api_key); -- 2. enfileira mais
$a$, $b$  -- 1 e 2. A ficha chega pela segunda API (fn_xbz_ingest_ficha_api); o site nao e mais lido.
  v_coll   := jsonb_build_object('fonte', 'segunda API');
  v_enq    := 0;
$b$],
    [c_alvo[1][1], $a$fn_site_promote_to_gold(p_only_new => true);$a$, $b$fn_site_promote_to_gold(p_limit => 300, p_only_new => true);$b$],
    [c_alvo[2][1], $a$AND s.name IS NOT NULL
        ON CONFLICT (product_id, category_id) DO NOTHING;$a$, $b$AND s.name IS NOT NULL
          -- quem decide categoria e a Prata; esta regra antiga so socorre produto sem nenhuma
          AND NOT EXISTS (SELECT 1 FROM public.product_category_assignments a WHERE a.product_id = s.product_id)
        ON CONFLICT (product_id, category_id) DO NOTHING;$b$]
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
