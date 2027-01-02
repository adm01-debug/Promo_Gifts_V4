CREATE OR REPLACE FUNCTION public.fn_quotes_recalc_no_fim()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  _quote_id uuid;
  _q        public.quotes%rowtype;
  _real     numeric(12,2);
  _subtotal numeric(12,2);
  _desconto numeric(12,2);
  _desconto_antes numeric(12,2);
  _frete    numeric(12,2);
  _linha_desc numeric(12,2);
begin
  if tg_table_name = 'quote_items' then
    -- item que muda de orcamento deixa o de origem com o total de antes: os dois lados sao recalculados
    _quote_id := coalesce(new.quote_id, old.quote_id);
    if tg_op = 'UPDATE' and old.quote_id is distinct from new.quote_id then
      perform public.fn_quote_recalcular_totais(old.quote_id);
    end if;
  else
    select i.quote_id into _quote_id
      from public.quote_items i
     where i.id = coalesce(new.quote_item_id, old.quote_item_id);
  end if;
  if _quote_id is null then
    return null;
  end if;

  -- Item alterado e aprovacao na mesma transacao: no momento da aprovacao a soma dos itens ainda nao fechava,
  -- e a aprovacao fecha o orcamento para fn_quote_recalcular_totais. Aqui, com a transacao inteira na mao,
  -- os numeros da conta sao conferidos com o que esta gravado, e so na divergencia o valor e refeito (nao
  -- reescreve orcamento fechado que ja esta certo; fn_quotes_enforce_immutability segue barrando o resto).
  select * into _q from public.quotes where id = _quote_id;
  if found and _q.status in ('approved', 'converted') then
    select s.subtotal_real, s.subtotal_apresentado, s.desconto_linhas_apresentado
      into _real, _subtotal, _linha_desc
      from public.fn_quote_somar_itens(_quote_id, _q.negotiation_markup_percent) s;
    _desconto := case when coalesce(_q.discount_percent, 0) > 0
                      then round(_subtotal * _q.discount_percent / 100.0, 2)
                      else coalesce(_q.discount_amount, 0) end;
    _frete := case when _q.shipping_type = 'fob_pre' then greatest(0, coalesce(_q.shipping_cost, 0)) else 0 end;
    if _q.subtotal is distinct from _subtotal
       or _q.discount_amount is distinct from _desconto
       or _q.total is distinct from _subtotal - _desconto + _frete
       or _q.real_subtotal is distinct from _real
       or _q.line_discount_amount is distinct from coalesce(_linha_desc, 0) then
      perform public.fn_quote_recalcular_totais(_quote_id);
    end if;
    return null;
  end if;

  -- No fim da transacao a conta e sempre refeita; a funcao so grava quando ha diferenca. Com o subtotal do
  -- cabecalho ja batendo com os itens, total e desconto enviados errados (discount_percent 10 com
  -- discount_amount 0, por exemplo) passavam sem comparacao.
  select discount_amount into _desconto_antes from public.quotes where id = _quote_id;
  perform public.fn_quote_recalcular_totais(_quote_id);
  -- Trava do desconto do vendedor: com o desconto mudado na conta, o desconto novo e gravado no cabecalho;
  -- esse UPDATE forca a trava de percentual e de valor (ela so dispara quando discount_amount muda).
  select * into _q from public.quotes where id = _quote_id;
  if found and _q.discount_amount is distinct from _desconto_antes then
    update public.quotes set discount_amount = _q.discount_amount where id = _quote_id;
  end if;
  -- Desconto que so existe na linha (nao muda coluna do cabecalho): a marca do desconto e derivada no UPDATE
  -- de quotes. So forca o UPDATE quando ha linha com desconto, senao toda edicao de item passaria pela
  -- trava do vendedor.
  if exists (select 1 from public.quote_items i where i.quote_id = _quote_id
              and (coalesce(i.discount_percentage, 0) > 0 or coalesce(i.discount_amount, 0) > 0))
     or exists (select 1 from public.quotes q
                cross join lateral public.fn_quote_somar_itens(q.id, q.negotiation_markup_percent) s
                where q.id = _quote_id
                  and q.line_discount_amount is distinct from s.desconto_linhas_apresentado) then
    update public.quotes set updated_at = now() where id = _quote_id;
  end if;
  return null;
end;
$function$
