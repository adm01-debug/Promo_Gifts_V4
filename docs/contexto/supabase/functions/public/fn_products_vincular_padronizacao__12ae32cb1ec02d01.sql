CREATE OR REPLACE FUNCTION public.fn_products_vincular_padronizacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Gatilho da Prata: so roda quando a linha vira 'promoted' com product_id. O produto so recebe o vinculo se
  -- estiver vazio (nunca troca um vinculo existente) e se o produto for do mesmo fornecedor da Prata.
  UPDATE public.products p
     SET padronizacao_id = NEW.id
   WHERE p.id = NEW.product_id
     AND p.padronizacao_id IS NULL
     AND p.supplier_id IS NOT DISTINCT FROM NEW.supplier_id;
  RETURN NULL;
END;
$function$
