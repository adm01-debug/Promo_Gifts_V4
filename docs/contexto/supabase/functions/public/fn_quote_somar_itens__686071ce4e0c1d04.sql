CREATE OR REPLACE FUNCTION public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)
 RETURNS TABLE(itens bigint, subtotal_real numeric, subtotal_apresentado numeric, desconto_linhas_real numeric, desconto_linhas_apresentado numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  with fator as (
    select 1 + least(50, greatest(0, coalesce(_acrescimo, 0))) / 100.0 as f
  ), linhas as (
    -- subtotal_real = valor antes de qualquer desconto (base do limite do vendedor);
    -- subtotal_apresentado = o que o cliente paga pela linha, ja sem o desconto do item (como a tela)
    select public.fn_quote_desconto_da_linha(i.linha_bruto, i.discount_percentage, i.discount_amount) as desconto_real,
           i.discount_percentage as pct,
           i.discount_amount as valor,
           i.linha_bruto as produto_real,
           i.quantity * round(i.unit_price * fator.f, 2)
             + coalesce((select round(sum(round(p.total_cost * fator.f, 2)), 2)
                           from public.quote_item_personalizations p
                          where p.quote_item_id = i.id),
                        round(coalesce(i.personalization_cost, 0) * fator.f, 2)) as produto
      from (
        select i.*, coalesce(i.quantity, 0) * coalesce(i.unit_price, 0) + coalesce(i.personalization_cost, 0) as linha_bruto
          from public.quote_items i
         where i.quote_id = _quote_id
      ) i
     cross join fator
  ), descontadas as (
    select produto_real, produto, desconto_real,
           public.fn_quote_desconto_da_linha(produto, pct, valor) as desconto_apresentado
      from linhas
  )
  select count(*),
         round(coalesce(sum(produto_real), 0), 2),
         round(coalesce(sum(produto - desconto_apresentado), 0), 2),
         round(coalesce(sum(desconto_real), 0), 2),
         round(coalesce(sum(desconto_apresentado), 0), 2)
    from descontadas;
$function$
