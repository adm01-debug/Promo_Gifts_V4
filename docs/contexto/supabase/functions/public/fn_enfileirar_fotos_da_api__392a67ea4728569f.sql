CREATE OR REPLACE FUNCTION public.fn_enfileirar_fotos_da_api(p_limit integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_max_por_produto constant integer := 10;
  v_produtos integer;
  v_imagens  integer;
  v_cor_produtos integer;
  v_cor_imagens  integer;
BEGIN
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

  RETURN jsonb_build_object('produtos', v_produtos, 'imagens', v_imagens,
                            'cores_produtos', v_cor_produtos, 'cores_imagens', v_cor_imagens, 'ts', now());
END;
$function$
