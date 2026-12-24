-- Migration: 20261226010000_fotos_por_cor_da_xbz
-- Rollback: supabase/rollbacks/20261226010000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, somente leitura):
--   A rotina noturna fotos-api-enfileirar (20261225140000) so busca foto de produto SEM nenhuma foto.
--   377 produtos XBZ ativos tem foto, mas 688 cores deles nao tem foto propria; 599 dessas cores tem a foto
--   da variacao na API (ImageLink, em supplier_products_raw da propria variacao).
--   Na esteira, a foto entrava sem variacao: so ficava ligada a cor quando o nome do arquivo trazia o nome da cor.
--
-- O QUE MUDA
--   1. fn_enfileirar_fotos_da_api ganha uma parte que roda primeiro: para produto XBZ, poe na esteira a foto de cada
--      cor sem foto propria, com a variacao informada. Produto ainda sem foto nenhuma tambem entra, e a primeira cor
--      vira a foto principal (ex.: necessaire P@15253, 6 cores, nenhuma foto). A parte antiga continua para o resto.
--   2. fn_xbz_harvest_image_batch grava a variacao da esteira na foto; o gatilho fn_auto_classify_product_image
--      ja completa a cor a partir dela. Sem variacao na esteira, tudo segue como antes.
--   Nao muda cron, grants nem a foto principal (as fotos de cor entram como galeria, ordem 100 em diante).

DO $mig$
DECLARE
  c_alvo constant text[][] := ARRAY[
    ['public.fn_enfileirar_fotos_da_api(integer)', '17c6e05e4da644189ee2becfa5ac52e2'],
    ['public.fn_xbz_harvest_image_batch()',        'bcb8f06a622df5359c9d9190e6eec8ac']
  ];
  c_troca constant text[][] := ARRAY[
    [c_alvo[1][1], $a$BEGIN
  WITH alvo AS ($a$,
     $b$BEGIN
  -- 1a parte (XBZ): uma foto por cor, com a variacao informada, para cor sem foto propria. Se o produto ainda nao tem
  -- nenhuma foto, a primeira cor vira a foto principal. Entram produtos inteiros (todas as cores juntas).
  WITH cor AS (
    SELECT DISTINCT ON (v.product_id, v.color_id)
           v.product_id, v.id AS variant_id, p.sku, p.supplier_id, btrim(r.raw_data ->> 'ImageLink') AS url,
           (EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = p.id AND i.is_active)
            OR EXISTS (SELECT 1 FROM public.xbz_gallery_staging g WHERE g.product_id = p.id AND g.status <> 'error')) AS tem_foto
      FROM public.product_variants v
      JOIN public.products p  ON p.id = v.product_id
      JOIN public.suppliers s ON s.id = p.supplier_id AND s.code = 'XBZ'
      JOIN public.supplier_products_raw r ON r.supplier_id = p.supplier_id AND r.supplier_sku = v.supplier_sku
     WHERE v.is_active AND v.color_id IS NOT NULL
       AND p.is_active AND p.is_deleted IS NOT TRUE
       AND btrim(r.raw_data ->> 'ImageLink') ~* '^https?://[a-z0-9][^[:space:]]*\.(jpe?g|png|webp)$'
       AND NOT EXISTS (SELECT 1 FROM public.product_images i
                        WHERE i.product_id = p.id AND i.is_active
                          AND (i.variant_id = v.id OR i.color_id = v.color_id
                               OR i.url_original = btrim(r.raw_data ->> 'ImageLink')))
       AND NOT EXISTS (SELECT 1 FROM public.xbz_gallery_staging g
                        WHERE g.product_id = p.id AND g.source_url = btrim(r.raw_data ->> 'ImageLink'))
     ORDER BY v.product_id, v.color_id, v.id
  ), ordem AS (
    SELECT c.*,
           row_number() OVER (PARTITION BY c.product_id ORDER BY c.url) AS rn,
           dense_rank() OVER (ORDER BY c.tem_foto, c.product_id) AS lote
      FROM cor c
  ), ins2 AS (
    INSERT INTO public.xbz_gallery_staging
           (sku, source_url, product_id, supplier_id, variant_id, image_type, is_primary, display_order,
            status, source, cf_custom_id, cf_filename)
    SELECT o.sku, o.url, o.product_id, o.supplier_id, o.variant_id,
           CASE WHEN NOT o.tem_foto AND o.rn = 1 THEN 'main' ELSE 'gallery' END,
           NOT o.tem_foto AND o.rn = 1,
           CASE WHEN o.tem_foto THEN 99 + o.rn ELSE o.rn - 1 END,
           'pending', 'api',
           'xbz-' || trim(both '-' from regexp_replace(lower(o.sku), '[^a-z0-9]+', '-', 'g'))
             || '-cor-' || left(md5(o.variant_id::text || o.url), 12),
           NULL
      FROM ordem o
     WHERE o.lote <= greatest(p_limit, 0)
    ON CONFLICT DO NOTHING
    RETURNING product_id
  )
  SELECT count(DISTINCT product_id), count(*) INTO v_cor_produtos, v_cor_imagens FROM ins2;

  -- 2a parte (como antes): produto sem foto que a 1a parte nao cobriu (a fila de 'api' do produto o exclui).
  WITH alvo AS ($b$],
    [c_alvo[1][1], $a$  RETURN jsonb_build_object('produtos', v_produtos, 'imagens', v_imagens, 'ts', now());$a$,
     $b$  RETURN jsonb_build_object('produtos', v_produtos, 'imagens', v_imagens,
                            'cores_produtos', v_cor_produtos, 'cores_imagens', v_cor_imagens, 'ts', now());$b$],
    [c_alvo[1][1], $a$  v_imagens  integer;
$a$, $b$  v_imagens  integer;
  v_cor_produtos integer;
  v_cor_imagens  integer;
$b$],
    [c_alvo[2][1], $a$xgs.product_id, xgs.display_order, xgs.source_url, xgs.image_type,$a$,
                   $b$xgs.product_id, xgs.display_order, xgs.source_url, xgs.image_type, xgs.variant_id,$b$],
    [c_alvo[2][1], $a$                    product_id, cloudflare_image_id, url_cdn, url_original,$a$,
                   $b$                    product_id, variant_id, cloudflare_image_id, url_cdn, url_original,$b$],
    [c_alvo[2][1], $a$                    v_rec.product_id, v_rec.cf_custom_id, v_cf_url, v_rec.source_url,$a$,
                   $b$                    v_rec.product_id, v_rec.variant_id, v_rec.cf_custom_id, v_cf_url, v_rec.source_url,$b$]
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
