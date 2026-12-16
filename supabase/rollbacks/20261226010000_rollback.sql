-- Rollback: 20261226010000_fotos_por_cor_da_xbz
-- Devolve as duas rotinas ao texto anterior. Fotos ja gravadas ficam (nada e apagado).

DO $mig$
DECLARE
  c_alvo constant text[][] := ARRAY[
    ['public.fn_enfileirar_fotos_da_api(integer)', '6f2063f760458a3ee2f4fcc993f8570e'],
    ['public.fn_xbz_harvest_image_batch()',        '1a57f9a23ac96d906651a916068b1062']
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
      IF length(v_def) - length(replace(v_def, c_troca[j][3], '')) <> length(c_troca[j][3]) THEN
        RAISE EXCEPTION '%: trecho % fora do numero esperado de ocorrencias', c_alvo[i][1], j;
      END IF;
      v_def := replace(v_def, c_troca[j][3], c_troca[j][2]);
    END LOOP;
    EXECUTE v_def;
  END LOOP;
END
$mig$;
