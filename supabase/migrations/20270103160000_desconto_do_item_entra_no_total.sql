-- Desconto do item entra no total do orcamento (total = soma das linhas).
--
-- Rollback: supabase/rollbacks/20270103160000_rollback.sql
--
-- Dois defeitos antigos, medidos na producao em 2026-12-31:
--   1. discount_amount no item baixava quote_items.subtotal (fn_quote_items_calc_subtotal)
--      mas o total do orcamento era somado do bruto (fn_quotes_recalc_subtotal_from_items):
--      linha e total desencontrados na proposta.
--   2. discount_percentage no item nao entrava em conta nenhuma: gravava e nao mudava nada.
--      A trigger BEFORE so dispara para quantity/unit_price/personalization_cost/discount_amount.
--
-- Ordem de aplicacao: DEPOIS de 20270103130000_total_do_orcamento_linha_a_linha (#6172).
-- A #6172 substitui fn_quotes_recalc_subtotal_from_items por um delegador e passa a conta
-- para fn_quote_somar_itens. Esta migration NAO recria a fn_quotes_recalc_subtotal_from_items
-- (seria regressao da #6172): a conta do desconto do item entra em fn_quote_somar_itens,
-- a mesma que a #6172 usa. O desconto do orcamento (percentual do cabecalho) e o frete
-- continuam como na #6172.
--
-- Regra unica: o subtotal da linha (ja com o desconto do item, percentual tendo
-- precedencia sobre o valor) e a fonte do total do orcamento. O percentual do item
-- incide sobre quantidade x preco + gravacoes da propria linha, limitado ao bruto.
--
-- Nao regrava orcamento existente: a funcao so roda quando o cabecalho ou um item muda.
-- Orcamentos aprovados/convertidos seguem intocados. Reaplicavel.

create or replace function public.fn_quote_items_calc_subtotal()
returns trigger
language plpgsql
security definer
set search_path to pg_catalog, public, pg_temp
as $$
declare
  _bruto    numeric(12,2);
  _desconto numeric(12,2);
begin
  _bruto := coalesce(new.quantity, 0) * coalesce(new.unit_price, 0)
          + coalesce(new.personalization_cost, 0);

  -- Percentual do item tem precedencia sobre o valor (mesma regra do desconto do orcamento).
  if coalesce(new.discount_percentage, 0) > 0 then
    _desconto := round(_bruto * least(100, greatest(0, new.discount_percentage)) / 100.0, 2);
  else
    _desconto := coalesce(new.discount_amount, 0);
  end if;

  new.subtotal := greatest(0, round(_bruto - _desconto, 2));
  return new;
end;
$$;
revoke all on function public.fn_quote_items_calc_subtotal() from public, anon, authenticated;
comment on function public.fn_quote_items_calc_subtotal() is
  'Subtotal da linha do orcamento: quantidade x preco + gravacoes, menos o desconto do item (percentual tem precedencia sobre valor, nunca passa do bruto).';

-- A trigger precisa acordar tambem quando o percentual muda (antes so o valor acordava).
drop trigger if exists trg_quote_items_calc_subtotal on public.quote_items;
create trigger trg_quote_items_calc_subtotal
  before insert or update of quantity, unit_price, personalization_cost,
                             discount_amount, discount_percentage
  on public.quote_items
  for each row execute function public.fn_quote_items_calc_subtotal();

-- Mesma conta da tela (calculateMarkedSubtotal): preco unitario e cada gravacao com o
-- acrescimo arredondados ao centavo, linha a linha; o desconto do item sai de cada linha.
-- Real = sem acrescimo; apresentado = com acrescimo.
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
           coalesce(g.apresentada, round(coalesce(i.personalization_cost, 0) * fator.f, 2)) as gravacao,
           least(100, greatest(0, coalesce(i.discount_percentage, 0))) as pct_item,
           greatest(0, coalesce(i.discount_amount, 0)) as valor_item
      from public.quote_items i
     cross join fator
      left join lateral (
        select sum(p.total_cost) as real, sum(round(p.total_cost * fator.f, 2)) as apresentada
          from public.quote_item_personalizations p
         where p.quote_item_id = i.id
      ) g on true
     where i.quote_id = _quote_id
  ), brutos as (
    select produto_real + gravacao_real as bruto_real,
           produto + gravacao as bruto,
           pct_item,
           valor_item
      from linhas
  ), descontos as (
    select bruto_real,
           bruto,
           case when pct_item > 0
                then least(bruto_real, round(bruto_real * pct_item / 100.0, 2))
                else least(bruto_real, valor_item) end as desconto_real,
           case when pct_item > 0
                then least(bruto, round(bruto * pct_item / 100.0, 2))
                else least(bruto, valor_item) end as desconto
      from brutos
  )
  select count(*),
         round(coalesce(sum(greatest(0, bruto_real - desconto_real)), 0), 2),
         round(coalesce(sum(greatest(0, bruto - desconto)), 0), 2)
    from descontos;
$$;
revoke all on function public.fn_quote_somar_itens(uuid, numeric) from public, anon, authenticated;
comment on function public.fn_quote_somar_itens(uuid, numeric) is
  'Soma dos itens do orcamento, sem e com acrescimo, arredondando linha a linha como a tela e descontando o desconto do item (percentual tem precedencia sobre valor).';

do $$
begin
  if not exists (
    select 1 from pg_trigger
     where tgname = 'trg_quote_items_calc_subtotal'
       and tgrelid = 'public.quote_items'::regclass
       and not tgisinternal
  ) then
    raise exception 'trg_quote_items_calc_subtotal nao criada';
  end if;
end $$;