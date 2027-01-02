-- E102: o desconto do item (R$ ou %) entra na linha, no subtotal, no total e no percentual do cabecalho.
-- Depende da 20270103130000 (total linha a linha). Nao regrava orcamento existente.
-- Substitui a 20270103160000 (#6224); vale com ou sem ela aplicada antes.
-- Tambem: recalculo com trava na linha do orcamento, para duas gravacoes simultaneas nao deixarem total antigo.
-- Desfazer: supabase/rollbacks/20270105150000_rollback.sql
begin;

do $$
begin
  if to_regprocedure('public.fn_quote_somar_itens(uuid,numeric)') is null then
    raise exception 'Aplique antes a 20270103130000: fn_quote_somar_itens nao existe';
  end if;
end $$;

-- Ponto unico do arredondamento do desconto da linha (gatilho do item, soma e recalculo usam esta conta).
-- Percentual tem precedencia sobre valor; nunca negativo nem maior que a linha.
create or replace function public.fn_quote_desconto_da_linha(_bruto numeric, _pct numeric, _valor numeric)
returns numeric
language sql
immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select least(greatest(0, coalesce(_bruto, 0)),
               case when coalesce(_pct, 0) > 0
                    then round(coalesce(_bruto, 0) * least(100, _pct) / 100.0, 2)
                    else greatest(0, coalesce(_valor, 0)) end);
$$;
revoke all on function public.fn_quote_desconto_da_linha(numeric, numeric, numeric) from public, anon;
grant execute on function public.fn_quote_desconto_da_linha(numeric, numeric, numeric) to authenticated, service_role;
comment on function public.fn_quote_desconto_da_linha(numeric, numeric, numeric) is
  'Desconto em reais de uma linha de orcamento. Unico ponto de arredondamento do desconto do item.';

create or replace function public.fn_quote_items_calc_subtotal()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  _bruto numeric;
begin
  _bruto := coalesce(new.quantity, 0) * coalesce(new.unit_price, 0) + coalesce(new.personalization_cost, 0);
  new.subtotal := greatest(0, _bruto - public.fn_quote_desconto_da_linha(_bruto, new.discount_percentage, new.discount_amount));
  return new;
end;
$$;
drop trigger if exists trg_quote_items_calc_subtotal on public.quote_items;
create trigger trg_quote_items_calc_subtotal
  before insert or update of quantity, unit_price, personalization_cost, discount_amount, discount_percentage
  on public.quote_items
  for each row execute function public.fn_quote_items_calc_subtotal();

create or replace function public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)
returns table (itens bigint, subtotal_real numeric, subtotal_apresentado numeric,
               desconto_linhas_real numeric, desconto_linhas_apresentado numeric)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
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
$$;

create or replace function public.fn_quote_recalcular_totais(_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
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
$$;

commit;
