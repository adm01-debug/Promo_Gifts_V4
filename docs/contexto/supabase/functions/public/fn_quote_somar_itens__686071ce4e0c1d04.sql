CREATE OR REPLACE FUNCTION public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)
 RETURNS TABLE(itens bigint, subtotal_real numeric, subtotal_apresentado numeric, desconto_linhas_real numeric, desconto_linhas_apresentado numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  with fator as (
    select 1 + least(50, greatest(0, coalesce(_acrescimo, 0))) / 100.0 as f
  ), linhas as (
    -- mesma conta do gatilho do item (fn_quote_items_calc_subtotal): o desconto do percentual e sobre a linha
    -- inteira (produto + gravacao), o desconto em valor e o campo discount_amount; nao existe desconto negativo
    select case when coalesce(i.discount_percentage, 0) > 0
                then round(i.linha_bruto * least(100, greatest(0, i.discount_percentage)) / 100.0, 2)
                else greatest(0, coalesce(i.discount_amount, 0)) end as desconto_real,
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
  )
  select count(*),
         round(coalesce(sum(produto_real), 0), 2),
         round(coalesce(sum(produto), 0), 2),
         round(coalesce(sum(desconto_real), 0), 2),
         round(coalesce(sum(round(desconto_real * fator.f, 2)), 0), 2)
    from linhas cross join fator;
$function$
