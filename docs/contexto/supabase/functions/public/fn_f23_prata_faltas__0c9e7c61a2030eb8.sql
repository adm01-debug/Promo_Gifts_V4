CREATE OR REPLACE FUNCTION public.fn_f23_prata_faltas(p produtos_padronizacao)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT NULLIF(COALESCE(jsonb_agg(e.item ORDER BY e.ord), '[]'::jsonb), '[]'::jsonb)
  FROM (
    SELECT 1 AS ord,
           jsonb_build_object('field', 'name', 'error', 'name_ausente: Prata sem nome', 'nivel', 'revisar') AS item
     WHERE COALESCE(btrim(p.name), '') = ''
    UNION ALL
    SELECT 2, jsonb_build_object('field', 'primary_image_url', 'error', 'sem_imagem', 'nivel', 'portao')
     WHERE 'sem_imagem' = ANY (public.fn_product_publication_missing(
             p.product_id, p.primary_image_url, p.images, p.suggested_price, p.cost_price))
    UNION ALL
    SELECT 3, jsonb_build_object('field', 'cost_price', 'error', 'sem_preco', 'nivel', 'portao')
     WHERE 'sem_preco' = ANY (public.fn_product_publication_missing(
             p.product_id, p.primary_image_url, p.images, p.suggested_price, p.cost_price))
    UNION ALL
    SELECT 4, jsonb_build_object('field', 'categoria_id', 'error', 'sem_categoria_final', 'nivel', 'revisar')
     WHERE p.categoria_id IS NULL OR p.categoria_id = 'c0000000-0000-0000-0000-000000000000'::uuid
    UNION ALL
    SELECT 5, jsonb_build_object('field', 'variantes', 'error', 'sem_variante', 'nivel', 'revisar')
     WHERE NOT EXISTS (
             SELECT 1 FROM public.produtos_padronizacao_variantes v
              WHERE v.supplier_id = p.supplier_id AND v.parent_reference = p.supplier_reference)
  ) e;
$function$
