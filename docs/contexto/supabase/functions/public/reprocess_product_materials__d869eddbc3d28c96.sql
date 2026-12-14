CREATE OR REPLACE FUNCTION public.reprocess_product_materials(p_batch_size integer DEFAULT 100, p_supplier_id uuid DEFAULT NULL::uuid, p_after_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(processed integer, materials_linked integer, products_with_materials integer, next_cursor uuid)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product RECORD;
  v_materials INTEGER;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_batch_size, 100), 1), 500);
  v_processed INTEGER := 0;
  v_linked INTEGER := 0;
  v_last_id UUID;
BEGIN
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden: requires admin role' USING ERRCODE = '42501';
  END IF;

  -- Produtos que ainda não têm nenhum material
  FOR v_product IN (
    SELECT p.id, p.supplier_id
    FROM products p
    WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
      AND (p_after_id IS NULL OR p.id > p_after_id)
      AND NOT EXISTS (SELECT 1 FROM product_materials pm WHERE pm.product_id = p.id)
    ORDER BY p.id
    LIMIT v_limit
  )
  LOOP
    v_last_id := v_product.id;
    v_materials := fn_link_product_materials(v_product.id, v_product.supplier_id);
    v_linked := v_linked + v_materials;
    v_processed := v_processed + 1;
  END LOOP;

  SELECT COUNT(DISTINCT pm.product_id)
  INTO products_with_materials
  FROM product_materials pm;

  processed := v_processed;
  materials_linked := v_linked;
  next_cursor := CASE WHEN v_processed >= v_limit THEN v_last_id ELSE NULL END;

  RETURN NEXT;
END;
$function$
