CREATE OR REPLACE FUNCTION public.fn_admin_list_publication_holds(p_only_open boolean DEFAULT true, p_limit integer DEFAULT 200)
 RETURNS TABLE(product_id uuid, product_name text, sku text, supplier_reference text, supplier_name text, reasons text[], created_at timestamp with time zone, released_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT h.product_id,
         p.name::text,
         p.sku::text,
         p.supplier_reference::text,
         s.name::text,
         h.reasons,
         h.created_at,
         h.released_at
  FROM public.product_publication_holds h
  LEFT JOIN public.products  p ON p.id = h.product_id
  LEFT JOIN public.suppliers s ON s.id = p.supplier_id
  WHERE (NOT COALESCE(p_only_open, true) OR h.released_at IS NULL)
  ORDER BY h.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 1000);
END;
$function$
