CREATE OR REPLACE FUNCTION public.fn_gravar_custo_importado(p_itens jsonb)
 RETURNS integer
 LANGUAGE sql
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH gravados AS (
    UPDATE public.products p
       SET cost_price = i.cost_price
      FROM jsonb_to_recordset(p_itens) AS i(sku text, cost_price numeric)
     WHERE p.sku = i.sku
       AND i.cost_price > 0
    RETURNING p.id
  )
  SELECT count(*)::integer FROM gravados;
$function$
