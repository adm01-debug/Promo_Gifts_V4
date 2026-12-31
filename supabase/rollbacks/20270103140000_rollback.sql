-- Rollback de 20270103140000_fn_custos_visiveis_fecha_para_logado
-- Devolve o predicado anterior. ATENCAO: o texto anterior deixa vendedor logado ler o custo pela API.
CREATE OR REPLACE FUNCTION public.fn_custos_visiveis()
 RETURNS TABLE(product_id uuid, cost_price numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER ROWS 10000
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT p.id, p.cost_price
  FROM public.products p
  WHERE (SELECT session_user <> 'authenticator'
             OR auth.role() = 'service_role'
             OR public.is_supervisor_or_above((SELECT auth.uid())));
$function$;
