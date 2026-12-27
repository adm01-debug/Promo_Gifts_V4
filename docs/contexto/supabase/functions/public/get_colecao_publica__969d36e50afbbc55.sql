CREATE OR REPLACE FUNCTION public.get_colecao_publica(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_col public.collections;
BEGIN
  -- Token curto nunca é válido: corta sondagem antes de tocar a tabela.
  IF p_token IS NULL OR pg_catalog.length(p_token) < 8 THEN
    RETURN NULL;
  END IF;

  -- Inexistente, expirado, despublicado ou excluído respondem igual (NULL), de propósito.
  SELECT * INTO v_col
  FROM public.collections c
  WHERE c.share_token = p_token
    AND c.is_public
    AND NOT c.is_deleted
    AND (c.share_expires_at IS NULL OR c.share_expires_at > pg_catalog.now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id',             v_col.id,
    'name',           v_col.name,
    'description',    v_col.description,
    'color',          v_col.icon_color,
    'icon',           v_col.icon,
    'shareExpiresAt', v_col.share_expires_at,
    'items', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id',           ci.id,
          'productId',    ci.product_id,
          'productName',  p.name,
          'colorName',    ci.color_name,
          'colorHex',     ci.color_hex,
          'thumbnailUrl', COALESCE(ci.thumbnail_url, p.primary_image_url),
          'priceAtSave',  ci.price_at_save,
          'notes',        ci.notes
        )
        ORDER BY ci.sort_order NULLS LAST, ci.created_at
      )
      FROM public.collection_items ci
      -- product_id é texto em collection_items; comparar como texto não falha em valor antigo.
      LEFT JOIN public.products p
        ON p.id::text = ci.product_id
       AND p.is_active
       AND p.is_deleted IS NOT TRUE
      WHERE ci.collection_id = v_col.id
    ), '[]'::jsonb)
  );
END;
$function$
