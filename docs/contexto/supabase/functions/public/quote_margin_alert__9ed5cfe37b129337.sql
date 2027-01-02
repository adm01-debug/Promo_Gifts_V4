CREATE OR REPLACE FUNCTION public.quote_margin_alert(p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO '', 'pg_temp'
AS $function$
declare
  v_quote     public.quotes%rowtype;
  v_venda     numeric;
  v_custo     numeric;
  v_itens     integer;
  v_sem_custo integer;
begin
  if auth.uid() is null or not public.is_coord_or_above(auth.uid()) then
    raise exception 'Apenas a gestão comercial vê a margem.' using errcode = '42501';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id;
  if not found or not public.user_is_org_member(v_quote.organization_id) then
    raise exception 'orcamento_nao_encontrado' using errcode = '42501';
  end if;

  select count(*),
         count(*) filter (where coalesce(p.cost_price, 0) <= 0),
         sum(qi.quantity * qi.unit_price) filter (where p.cost_price > 0),
         sum(qi.quantity * p.cost_price)  filter (where p.cost_price > 0)
    into v_itens, v_sem_custo, v_venda, v_custo
    from public.quote_items qi
    left join public.products p on p.id = qi.product_id
   where qi.quote_id = p_quote_id;

  -- o desconto real (ja sem a margem de negociacao) incide sobre o preco de tabela do item
  v_venda := round(v_venda * (1 - coalesce(v_quote.real_discount_percent, 0) / 100.0), 2);

  return jsonb_build_object(
    'custo_disponivel', coalesce(v_custo, 0) > 0,
    'itens', v_itens,
    'itens_sem_custo', v_sem_custo,
    'multiplo_do_custo', case when v_custo > 0 then round(v_venda / v_custo, 2) end,
    'margem_percentual', case when v_custo > 0 and v_venda > 0
                              then round((v_venda - v_custo) / v_venda * 100, 1) end,
    'abaixo_de_2x', coalesce(v_custo > 0 and v_venda < 2 * v_custo, false)
  );
end;
$function$
