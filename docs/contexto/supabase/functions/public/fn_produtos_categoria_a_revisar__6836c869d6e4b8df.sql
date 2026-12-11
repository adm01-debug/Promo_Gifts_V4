CREATE OR REPLACE FUNCTION public.fn_produtos_categoria_a_revisar(p_fornecedor uuid DEFAULT NULL::uuid, p_busca text DEFAULT NULL::text, p_limite integer DEFAULT 100, p_offset integer DEFAULT 0)
 RETURNS TABLE(product_id uuid, sku text, nome text, fornecedor text, imagem text, categoria_id uuid, categoria_caminho text, qtd_subcategorias integer, total bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_busca  text := NULLIF(btrim(COALESCE(p_busca, '')), '');
  v_limite integer := LEAST(GREATEST(COALESCE(p_limite, 100), 1), 500);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_padrao text;
BEGIN
  IF NOT COALESCE(public.is_admin_or_above(auth.uid()), false) THEN
    RAISE EXCEPTION 'Acesso negado: só administradores revisam categoria de produto.'
      USING ERRCODE = '42501';
  END IF;

  IF v_busca IS NOT NULL THEN
    -- Busca literal: % e _ digitados não viram curinga.
    v_padrao := '%' || replace(replace(replace(v_busca, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  RETURN QUERY
  WITH filhas AS (
    SELECT c.parent_id, count(*)::integer AS qtd
      FROM categories c
     WHERE c.is_active
       AND c.parent_id IS NOT NULL
     GROUP BY c.parent_id
  ),
  fila AS (
    SELECT p.id,
           p.sku::text                   AS sku,
           p.name::text                  AS nome,
           s.name::text                  AS fornecedor,
           p.primary_image_url::text     AS imagem,
           p.category_id,
           cat.full_path_readable::text  AS categoria_caminho,
           COALESCE(f.qtd, 0)            AS qtd_subcategorias
      FROM products p
      LEFT JOIN filhas f      ON f.parent_id = p.category_id
      LEFT JOIN categories cat ON cat.id = p.category_id
      LEFT JOIN suppliers s   ON s.id = p.supplier_id
     WHERE p.is_active
       AND p.deleted_at IS NULL
       AND (p.category_id IS NULL OR f.qtd IS NOT NULL)
       AND (p_fornecedor IS NULL OR p.supplier_id = p_fornecedor)
       AND (
         v_padrao IS NULL
         OR p.name ILIKE v_padrao
         OR p.sku ILIKE v_padrao
         OR p.sku_promo::text ILIKE v_padrao
       )
  )
  SELECT fila.id,
         fila.sku,
         fila.nome,
         fila.fornecedor,
         fila.imagem,
         fila.category_id,
         fila.categoria_caminho,
         fila.qtd_subcategorias,
         count(*) OVER ()::bigint
    FROM fila
   ORDER BY fila.fornecedor NULLS LAST, fila.nome, fila.id
   LIMIT v_limite
  OFFSET v_offset;
END;
$function$
