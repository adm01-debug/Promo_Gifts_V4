CREATE OR REPLACE FUNCTION public.fn_definir_categoria_produto(p_product_id uuid, p_category_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso negado: só administradores revisam categoria de produto.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = p_category_id AND c.is_active)
     OR EXISTS (SELECT 1 FROM public.categories k WHERE k.parent_id = p_category_id AND k.is_active) THEN
    RAISE EXCEPTION 'Categoria inválida: escolha uma subcategoria final ativa.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.products SET category_id = p_category_id, updated_at = now()
   WHERE id = p_product_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produto não encontrado.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.product_category_assignments SET is_primary = false
   WHERE product_id = p_product_id AND is_primary AND category_id <> p_category_id;
  INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
  VALUES (p_product_id, p_category_id, true, 0, now())
  ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = true;
END;
$function$
