CREATE OR REPLACE FUNCTION public.fn_quote_recalcular_se_fechou(_quote_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
  -- No meio da gravacao a conta so e refeita quando a soma dos itens fecha com o subtotal do cabecalho.
  -- Recalcular a cada item comparava o desconto do orcamento inteiro com o primeiro item (R$ 150 sobre dois
  -- itens de R$ 1.000 virava 15%) e a trava do vendedor recusava desconto permitido. Sem itens ou com a
  -- soma ainda aberta, sai aqui; o fim da transacao (fn_quotes_recalc_no_fim) confere sempre e fecha a conta.
  if not exists (
    select 1
      from public.quotes q
      cross join lateral public.fn_quote_somar_itens(q.id, q.negotiation_markup_percent) s
     where q.id = _quote_id
       and s.itens > 0
       and s.subtotal_apresentado is not distinct from q.subtotal
  ) then
    return;
  end if;
  perform public.fn_quote_recalcular_totais(_quote_id);
  -- Desconto do cabecalho mudou na conta (cliente mandou percentual x valor errado): grava o desconto novo,
  -- que forca a trava de percentual e de valor do vendedor (so dispara quando essas colunas mudam).
  update public.quotes q
     set discount_amount = case when coalesce(q.discount_percent, 0) > 0
                                then round(coalesce(q.subtotal, 0) * least(100, greatest(0, q.discount_percent)) / 100.0, 2)
                                else q.discount_amount end,
         updated_at = now()
   where q.id = _quote_id
     and q.status not in ('approved', 'converted')
     and q.discount_amount is distinct from case when coalesce(q.discount_percent, 0) > 0
                                                 then round(coalesce(q.subtotal, 0) * least(100, greatest(0, q.discount_percent)) / 100.0, 2)
                                                 else q.discount_amount end;
end;
$function$
