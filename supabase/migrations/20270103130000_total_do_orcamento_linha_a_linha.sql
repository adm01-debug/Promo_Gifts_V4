-- Total do orcamento calculado no banco com a mesma conta da tela.
--
-- Rollback: supabase/rollbacks/20270103130000_rollback.sql
--
-- A tela soma linha a linha: preco unitario com o acrescimo, arredondado ao centavo, x quantidade, mais cada
-- gravacao com o acrescimo, arredondada (calculateMarkedSubtotal, src/hooks/quotes/quoteHelpers.ts).
-- O banco aplicava o acrescimo sobre a soma e arredondava uma vez so: 1,01 x 7 com 13% dava 7,99, e a proposta
-- impressa somava 7,98. Tres mudancas:
--   1. fn_quote_somar_itens: a conta num lugar so, usada pelos gatilhos.
--   2. Subtotal real vem da soma dos itens, nao mais de dividir o apresentado pelo acrescimo (so antes dos itens).
--   3. Mudar acrescimo, desconto, frete ou total no cabecalho tambem recalcula: o valor gravado e sempre o do banco.
-- Sem acrescimo a conta e a de antes. Nao regrava orcamento existente; aprovado e convertido seguem intocados.
-- Reaplicavel.

create or replace function public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)
returns table (itens bigint, subtotal_real numeric, subtotal_apresentado numeric)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with fator as (
    select 1 + least(50, greatest(0, coalesce(_acrescimo, 0))) / 100.0 as f
  ), linhas as (
    select i.quantity * i.unit_price as produto_real,
           i.quantity * round(i.unit_price * fator.f, 2) as produto,
           coalesce(g.real, i.personalization_cost, 0) as gravacao_real,
           coalesce(g.apresentada, round(coalesce(i.personalization_cost, 0) * fator.f, 2)) as gravacao
      from public.quote_items i
     cross join fator
      left join lateral (
        select sum(p.total_cost) as real, sum(round(p.total_cost * fator.f, 2)) as apresentada
          from public.quote_item_personalizations p
         where p.quote_item_id = i.id
      ) g on true
     where i.quote_id = _quote_id
  )
  select count(*),
         round(coalesce(sum(produto_real + gravacao_real), 0), 2),
         round(coalesce(sum(produto + gravacao), 0), 2)
    from linhas;
$$;
revoke all on function public.fn_quote_somar_itens(uuid, numeric) from public, anon, authenticated;
comment on function public.fn_quote_somar_itens(uuid, numeric) is
  'Soma dos itens do orcamento, sem e com acrescimo, arredondando linha a linha como a tela.';

create or replace function public.fn_quote_recalcular_totais(_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  _q          public.quotes%rowtype;
  _real       numeric(12,2);
  _subtotal   numeric(12,2);
  _desconto   numeric(12,2);
  _frete      numeric(12,2);
begin
  select * into _q from public.quotes where id = _quote_id;
  if not found or _q.status in ('approved', 'converted') then
    return;
  end if;

  select s.subtotal_real, s.subtotal_apresentado into _real, _subtotal
    from public.fn_quote_somar_itens(_quote_id, _q.negotiation_markup_percent) s;

  -- o percentual tem prioridade sobre o valor, como na tela
  _desconto := case when coalesce(_q.discount_percent, 0) > 0
                    then round(_subtotal * _q.discount_percent / 100.0, 2)
                    else coalesce(_q.discount_amount, 0) end;
  -- so o frete pre-negociado entra no total
  _frete := case when _q.shipping_type = 'fob_pre' then greatest(0, coalesce(_q.shipping_cost, 0)) else 0 end;

  update public.quotes
     set subtotal = _subtotal,
         discount_amount = _desconto,
         total = _subtotal - _desconto + _frete,
         updated_at = now()
   where id = _quote_id
     and (subtotal is distinct from _subtotal
       or discount_amount is distinct from _desconto
       or total is distinct from _subtotal - _desconto + _frete
       or real_subtotal is distinct from _real);
end;
$$;
revoke all on function public.fn_quote_recalcular_totais(uuid) from public, anon, authenticated;
comment on function public.fn_quote_recalcular_totais(uuid) is
  'Regrava subtotal, desconto e total do orcamento a partir dos itens. Unica conta de total do banco.';

create or replace function public.fn_quotes_recalc_subtotal_from_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if coalesce(new.quote_id, old.quote_id) is not null then
    perform public.fn_quote_recalcular_totais(coalesce(new.quote_id, old.quote_id));
  end if;
  return coalesce(new, old);
end;
$$;

-- Gravacao: duas de R$ 0,335 com acrescimo nao somam o mesmo que R$ 0,67 com acrescimo. O item pode ja ter o
-- custo certo (nada a atualizar nele) e o total ainda precisar da conta por gravacao.
create or replace function public.fn_qip_propagate_to_quote_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  _quote_item_id uuid := coalesce(new.quote_item_id, old.quote_item_id);
  _custo         numeric(12,2);
  _quote_id      uuid;
begin
  select coalesce(sum(total_cost), 0) into _custo
    from public.quote_item_personalizations
   where quote_item_id = _quote_item_id;

  update public.quote_items
     set personalization_cost = _custo,
         has_personalization = (_custo > 0),
         updated_at = now()
   where id = _quote_item_id
     and personalization_cost is distinct from _custo;

  if not found then
    select quote_id into _quote_id from public.quote_items where id = _quote_item_id;
    if _quote_id is not null then
      perform public.fn_quote_recalcular_totais(_quote_id);
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.fn_quotes_calc_real_values()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_acrescimo numeric := least(50, greatest(0, coalesce(new.negotiation_markup_percent, 0)));
  v_desconto  numeric;
  v_real      numeric;
begin
  -- A soma dos itens so vale quando fecha com o subtotal desta linha. Ao salvar, o cabecalho novo chega antes
  -- dos itens novos: comparar com os itens antigos acusaria desconto que nao existe.
  if tg_op = 'UPDATE' then
    select s.subtotal_real into v_real
      from public.fn_quote_somar_itens(new.id, v_acrescimo) s
     where s.itens > 0 and s.subtotal_apresentado = new.subtotal;
  end if;
  new.real_subtotal := coalesce(v_real,
    case when v_acrescimo > 0 then round(new.subtotal / (1 + v_acrescimo / 100.0), 2) else new.subtotal end);

  -- desconto efetivo derivado no servidor: o percentual tem precedencia sobre o valor
  v_desconto := case when coalesce(new.discount_percent, 0) > 0
                     then round(new.subtotal * new.discount_percent / 100.0, 2)
                     else coalesce(new.discount_amount, 0) end;

  new.real_discount_percent := case when new.real_subtotal > 0
    then round((new.real_subtotal - (new.subtotal - v_desconto)) / new.real_subtotal * 100, 2)
    else 0 end;
  return new;
end;
$$;
revoke all on function public.fn_quotes_calc_real_values() from public, anon, authenticated;

create or replace function public.fn_quotes_recalc_from_header()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if exists (select 1 from public.quote_items i where i.quote_id = new.id) then
    perform public.fn_quote_recalcular_totais(new.id);
  end if;
  return null;
end;
$$;
revoke all on function public.fn_quotes_recalc_from_header() from public, anon, authenticated;

-- no fim da transacao: a tela grava o cabecalho antes dos itens
drop trigger if exists trg_quotes_recalc_from_header on public.quotes;
create constraint trigger trg_quotes_recalc_from_header
  after update of subtotal, total, discount_percent, discount_amount, negotiation_markup_percent,
                  shipping_type, shipping_cost
  on public.quotes
  deferrable initially deferred
  for each row when (
    old.subtotal is distinct from new.subtotal
    or old.total is distinct from new.total
    or old.discount_percent is distinct from new.discount_percent
    or old.discount_amount is distinct from new.discount_amount
    or old.negotiation_markup_percent is distinct from new.negotiation_markup_percent
    or old.shipping_type is distinct from new.shipping_type
    or old.shipping_cost is distinct from new.shipping_cost
  )
  execute function public.fn_quotes_recalc_from_header();
