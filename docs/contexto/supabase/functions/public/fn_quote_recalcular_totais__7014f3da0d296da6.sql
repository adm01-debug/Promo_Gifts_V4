CREATE OR REPLACE FUNCTION public.fn_quote_recalcular_totais(_quote_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  _q          public.quotes%rowtype;
  _itens      bigint;
  _real       numeric(12,2);
  _subtotal   numeric(12,2);
  _soma_apresentada numeric(12,2);
  _desconto   numeric(12,2);
  _frete      numeric(12,2);
  _soma_item  numeric(12,2);
  _esperado   numeric(12,2);
  _linha      record;
  _bruto      numeric(12,2);
begin
  -- trava a linha do orcamento: duas gravacoes simultaneas recalculam uma de cada vez, com as linhas ja gravadas
  -- ("no key": nao disputa com a chave estrangeira de quem esta inserindo item)
  select * into _q from public.quotes where id = _quote_id for no key update;
  -- orcamento fechado com a conta certa fica como esta; fechado com total de antes e refeito (aprovou junto
  -- com a mudanca do item); o resto e sempre recalculado
  if not found then
    return;
  end if;

  -- orcamento fechado em transacao anterior nao e mexido por item: so o fechado nesta transacao (item e
  -- aprovacao juntos) passa pelo recalculo
  if _q.status in ('approved', 'converted')
     and position(_quote_id::text in coalesce(current_setting('app.quotes_fechados_tx', true), '')) = 0 then
    return;
  end if;

  select s.subtotal_real, s.subtotal_apresentado, s.itens into _real, _soma_apresentada, _itens
    from public.fn_quote_somar_itens(_quote_id, _q.negotiation_markup_percent) s;

  -- a soma manda no subtotal, inclusive sem itens (oracamento vazio e subtotal zero, nunca nulo)
  _subtotal := coalesce(_soma_apresentada, 0);

  -- a gravacao lancada em quote_item_personalizations e a que fica na tabela a parte: o subtotal do item passa a
  -- sair dela (mesma regra do item avulso, com o desconto do item)
  -- Desconto negativo nao e desconto: o item com valor negativo e regravado com o subtotal certo (o gatilho do
  -- item nao recebe valor negativo).
  -- O loop desfaz o estrago de um desconto negativo gravado no item (gatilho antigo deixava o subtotal
  -- maior que a conta); qualquer item divergente e regravado com a mesma conta da soma.
  -- O loop regrava o subtotal de TODO item divergente (inclusive sem gravacao propria): um desconto
  -- negativo gravado no item (gatilho antigo) inflava a linha e a soma ignorava o negativo; a conta da
  -- linha passa a ser a mesma da soma.
  for _linha in
    select i.id, i.quantity, i.unit_price, i.personalization_cost, i.discount_percentage, i.discount_amount,
           i.subtotal, sum(p.total_cost) as gravacao
      from public.quote_items i
      left join public.quote_item_personalizations p on p.quote_item_id = i.id
     where i.quote_id = _quote_id
     group by i.id
  loop
    _bruto := coalesce(_linha.quantity, 0) * coalesce(_linha.unit_price, 0) + coalesce(_linha.gravacao, _linha.personalization_cost, 0);
    _soma_item := greatest(0, _bruto) - public.fn_quote_desconto_da_linha(_bruto, _linha.discount_percentage, _linha.discount_amount);
    if _linha.subtotal is distinct from _soma_item then
      update public.quote_items set subtotal = _soma_item where id = _linha.id;
    end if;
  end loop;
  -- o percentual tem prioridade sobre o valor, como na tela. O desconto pertence ao subtotal gravado do
  -- orcamento (a soma dos itens, ja com o acrescimo): reconstruir o desconto pela soma real x fator mudaria
  -- o centavo e marcaria pending sem motivo
  _desconto := case when coalesce(_q.discount_percent, 0) > 0
                    then round(_subtotal * least(100, greatest(0, _q.discount_percent)) / 100.0, 2)
                    else greatest(0, coalesce(_q.discount_amount, 0)) end;
  -- so o frete pre-negociado entra no total
  _frete := case when _q.shipping_type = 'fob_pre' then greatest(0, coalesce(_q.shipping_cost, 0)) else 0 end;
  _esperado := greatest(0, _subtotal - _desconto) + _frete;

  -- cabecalho e itens na mesma transacao: a soma dos itens manda no subtotal e no total (o cabecalho chegou
  -- antes dos itens); num orcamento fechado o total de antes nao e regravado, mas o real e o desconto efetivo
  -- sao, para a conferencia de desconto enxergar o que o item mudou
  update public.quotes
     set subtotal = _subtotal,
         discount_amount = _desconto,
         total = _esperado,
         real_subtotal = case when _q.status in ('approved', 'converted')
                              then _q.real_subtotal else _real end,
         updated_at = now()
   where id = _quote_id
     and (subtotal is distinct from _subtotal
       or discount_amount is distinct from _desconto
       or total is distinct from _esperado
       or (_q.status not in ('approved', 'converted') and real_subtotal is distinct from _real));
end;
$function$
