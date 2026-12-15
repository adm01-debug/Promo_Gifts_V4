-- Migration: 20261225140000_fotos_pela_api_do_fornecedor
-- Rollback: supabase/rollbacks/20261225140000_rollback.sql
--
-- CAUSA (medida em producao, 15/12/2026, somente leitura):
--   845 produtos ativos sem nenhuma linha ativa em product_images (717 XBZ, 114 SOMARCAS, 14 ASIA).
--   XBZ e SOMARCAS so ganhavam foto pela leitura do site do fornecedor (site_data->'imagens'), que nao
--   coleta nada desde 30/07/2026: HTTP 402 em 10.055 linhas XBZ e 1.250 SOMARCAS.
--   A esteira de envio (xbz_gallery_staging -> fn_xbz_run_image_cycle, cron xbz-image-cycle) esta viva,
--   mas ninguem a alimenta. Na ASIA, 13 dos 14 estao presos em 'quarantine' ou dividem o link com outro
--   produto (asia_image_import_queue tem UNIQUE em url_original).
--   As APIs ja trazem as fotos em raw_data: ImageLink (XBZ), url_foto e matriz_de_fotos_adicionais
--   (SOMARCAS), imagem e galeria (ASIA). Com elas, 724 dos 845 passam a ter foto (2.370 imagens).
--   Os outros 121 sao XBZ cuja API manda link sem arquivo de imagem.
--
-- O QUE MUDA
--   1. fn_enfileirar_fotos_da_api(p_limit): poe na esteira as fotos da API dos produtos ativos sem foto.
--      So insere em xbz_gallery_staging; nao altera nem apaga produto ou imagem.
--   2. fn_xbz_harvest_image_batch e fn_xbz_dispatch_image_batch deixam de gravar 'XBZ' fixo e usam o
--      fornecedor da linha (supplier_id). Linha sem supplier_id continua XBZ.
--   3. Cron fotos-api-enfileirar, antes da janela do xbz-image-cycle (1h as 8h59 UTC, 50 por ciclo).

-- 1. Enfileirar ---------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_enfileirar_fotos_da_api(p_limit integer DEFAULT 200)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  c_max_por_produto constant integer := 10;
  v_produtos integer;
  v_imagens  integer;
BEGIN
  WITH alvo AS (
    SELECT p.id, p.sku, p.supplier_id, s.code, p.primary_image_url
      FROM public.products p
      JOIN public.suppliers s ON s.id = p.supplier_id
     WHERE p.is_active
       AND p.is_deleted IS NOT TRUE
       AND s.code IN ('XBZ', 'SOMARCAS', 'ASIA')
       -- ASIA tem fila propria (asia_image_import_queue); so entra aqui o que ela nao resolveu em 2 dias.
       AND (s.code <> 'ASIA' OR p.created_at < now() - interval '2 days')
       AND NOT EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = p.id AND i.is_active)
       AND NOT EXISTS (SELECT 1 FROM public.xbz_gallery_staging g WHERE g.product_id = p.id AND g.source = 'api')
  ), bruto AS (
    SELECT a.id, a.sku, a.supplier_id, a.code, f.url, f.prioridade
      FROM alvo a
     CROSS JOIN LATERAL (
       SELECT btrim(a.primary_image_url) AS url, 0 AS prioridade
       UNION ALL
       SELECT btrim(r.raw_data ->> (CASE a.code WHEN 'XBZ' THEN 'ImageLink' WHEN 'SOMARCAS' THEN 'url_foto' ELSE 'imagem' END)), 1
         FROM public.supplier_products_raw r
        WHERE r.product_id = a.id
       UNION ALL
       SELECT btrim(m), 2
         FROM public.supplier_products_raw r
        CROSS JOIN LATERAL regexp_split_to_table(r.raw_data ->> 'matriz_de_fotos_adicionais', '\|') AS m
        WHERE r.product_id = a.id AND a.code = 'SOMARCAS'
       UNION ALL
       SELECT btrim(g), 2
         FROM public.supplier_products_raw r
        CROSS JOIN LATERAL jsonb_array_elements_text(
                CASE WHEN jsonb_typeof(r.raw_data -> 'galeria') = 'array' THEN r.raw_data -> 'galeria' ELSE '[]'::jsonb END) AS g
        WHERE r.product_id = a.id AND a.code = 'ASIA'
     ) f
     -- Exige arquivo de imagem: a XBZ manda links como https://cdn.xbzbrindes.com.br/12214, que sao pagina.
     WHERE f.url ~* '^https?://[a-z0-9][^[:space:]]*\.(jpe?g|png|webp)$'
  ), unico AS (
    SELECT b.id, b.sku, b.supplier_id, b.code, b.url, min(b.prioridade) AS prioridade
      FROM bruto b
     GROUP BY b.id, b.sku, b.supplier_id, b.code, b.url
  ), ordenado AS (
    SELECT u.*,
           row_number() OVER (PARTITION BY u.id ORDER BY u.prioridade, u.url) AS ordem,
           dense_rank() OVER (ORDER BY u.id) AS lote
      FROM unico u
  ), ins AS (
    INSERT INTO public.xbz_gallery_staging
           (sku, source_url, product_id, supplier_id, image_type, is_primary, display_order,
            status, source, cf_custom_id, cf_filename)
    SELECT o.sku, o.url, o.id, o.supplier_id,
           CASE WHEN o.ordem = 1 THEN 'main' ELSE 'gallery' END,
           o.ordem = 1,
           o.ordem - 1,
           'pending', 'api',
           lower(o.code) || '-' || trim(both '-' from regexp_replace(lower(o.sku), '[^a-z0-9]+', '-', 'g'))
             || '-api-' || left(md5(o.id::text || o.url), 12),
           NULL
      FROM ordenado o
     WHERE o.lote <= greatest(p_limit, 0)
       AND o.ordem <= c_max_por_produto
    ON CONFLICT DO NOTHING
    RETURNING product_id
  )
  SELECT count(DISTINCT product_id), count(*) INTO v_produtos, v_imagens FROM ins;

  RETURN jsonb_build_object('produtos', v_produtos, 'imagens', v_imagens, 'ts', now());
END;
$fn$;

COMMENT ON FUNCTION public.fn_enfileirar_fotos_da_api(integer) IS
  'Poe na esteira xbz_gallery_staging (source=api) as fotos que a API do fornecedor manda, para produto ativo sem foto (XBZ, SOMARCAS, ASIA). Chamador: cron fotos-api-enfileirar.';

REVOKE ALL ON FUNCTION public.fn_enfileirar_fotos_da_api(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_enfileirar_fotos_da_api(integer) TO service_role;

-- 2. Esteira usa o fornecedor da linha (substituicao textual com guarda de md5) --------------------------
DO $mig$
DECLARE
  v_def text;

  -- troca v_de por v_para e falha se o trecho nao aparecer exatamente uma vez
  v_h constant text[][] := ARRAY[
    [E'               r.status_code,\n', E'               r.status_code,\n               COALESCE((SELECT s.code FROM public.suppliers s WHERE s.id = xgs.supplier_id), ''XBZ'') AS supplier_code,\n'],
    [E'''XBZ'',''XBZ'', false, true, c_org', E'v_rec.supplier_code, v_rec.supplier_code, false, true, c_org']
  ];
  v_d constant text[][] := ARRAY[
    [E'               xgs.image_type\n', E'               xgs.image_type,\n               COALESCE((SELECT s.code FROM public.suppliers s WHERE s.id = xgs.supplier_id), ''XBZ'') AS supplier_code\n'],
    [E'''supplier'',''xbz''', E'''supplier'',lower(v_img.supplier_code)']
  ];
  i integer;
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.fn_xbz_harvest_image_batch()'::regprocedure) <> '74da406e3744430d77dc42310892b01b' THEN
    RAISE EXCEPTION 'deriva: fn_xbz_harvest_image_batch() vivo difere do esperado';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.fn_xbz_dispatch_image_batch(integer)'::regprocedure) <> 'c6ad72a27eda752c2d4710cd4f333ae7' THEN
    RAISE EXCEPTION 'deriva: fn_xbz_dispatch_image_batch(integer) vivo difere do esperado';
  END IF;

  v_def := pg_get_functiondef('public.fn_xbz_harvest_image_batch()'::regprocedure);
  FOR i IN 1 .. array_length(v_h, 1) LOOP
    IF length(v_def) - length(replace(v_def, v_h[i][1], '')) <> length(v_h[i][1]) THEN
      RAISE EXCEPTION 'harvest: trecho % nao encontrado exatamente uma vez', i;
    END IF;
    v_def := replace(v_def, v_h[i][1], v_h[i][2]);
  END LOOP;
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.fn_xbz_dispatch_image_batch(integer)'::regprocedure);
  FOR i IN 1 .. array_length(v_d, 1) LOOP
    IF length(v_def) - length(replace(v_def, v_d[i][1], '')) <> length(v_d[i][1]) THEN
      RAISE EXCEPTION 'dispatch: trecho % nao encontrado exatamente uma vez', i;
    END IF;
    v_def := replace(v_def, v_d[i][1], v_d[i][2]);
  END LOOP;
  EXECUTE v_def;
END
$mig$;

-- 3. Cron ------------------------------------------------------------------------------------------------
DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'fotos-api-enfileirar') THEN
    PERFORM cron.unschedule('fotos-api-enfileirar');
  END IF;
  PERFORM cron.schedule(
    'fotos-api-enfileirar',
    '50 0-7 * * *',
    $cmd$SELECT public.fn_cron_safe_run(9261225::bigint, 'SELECT public.fn_enfileirar_fotos_da_api(200);', 60000, 'fotos-api');$cmd$
  );
END
$cron$;
