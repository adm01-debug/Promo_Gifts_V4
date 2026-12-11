CREATE OR REPLACE FUNCTION public.fn_product_publication_missing(p_product_id uuid, p_primary_image_url text, p_images jsonb, p_sale_price numeric, p_cost_price numeric)
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT array_remove(ARRAY[
    CASE WHEN NOT (
           COALESCE(p_primary_image_url, '') <> ''
        OR (jsonb_typeof(p_images) = 'array' AND jsonb_array_length(p_images) > 0)
        OR EXISTS (SELECT 1 FROM public.product_images pi
                   WHERE pi.product_id = p_product_id AND pi.is_active = true)
    ) THEN 'sem_imagem' END,
    CASE WHEN NOT (COALESCE(p_sale_price, 0) > 0 OR COALESCE(p_cost_price, 0) > 0)
         THEN 'sem_preco' END
  ], NULL)::text[];
$function$
