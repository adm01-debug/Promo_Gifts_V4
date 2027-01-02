CREATE OR REPLACE FUNCTION public.fn_quotes_min_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO '', 'pg_temp'
AS $function$
declare
  v_regra  public.quote_commercial_rules%rowtype;
  v_quote  public.quotes%rowtype;
  v_valor  numeric;
begin
  if auth.uid() is null then return null; end if;

  select * into v_regra from public.quote_commercial_rules;
  if not found or v_regra.min_order_mode <> 'bloquear' then return null; end if;

  -- le a linha final: os itens podem ter mudado depois do evento que disparou o gatilho
  select * into v_quote from public.quotes where id = new.id;
  if not found or v_quote.status <> 'sent' then return null; end if;

  -- mercadoria com desconto, sem frete (mesma conta de fn_quotes_calc_real_values)
  v_valor := coalesce(v_quote.subtotal, 0) - case
    when coalesce(v_quote.discount_percent, 0) > 0
      then round(coalesce(v_quote.subtotal, 0) * v_quote.discount_percent / 100.0, 2)
    else coalesce(v_quote.discount_amount, 0) end;

  if v_valor < v_regra.min_order_value and not public.is_coord_or_above(auth.uid()) then
    raise exception 'Pedido de R$ % abaixo do mínimo de R$ %. Fale com o Coordenador Comercial para liberar.',
      to_char(v_valor, 'FM999999990.00'), to_char(v_regra.min_order_value, 'FM999999990.00')
      using errcode = '23514', hint = 'pedido_minimo';
  end if;
  return null;
end;
$function$
