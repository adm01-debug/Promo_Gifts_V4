-- Desconto do item entra no total do orcamento (total = soma das linhas).
--
-- Rollback: supabase/rollbacks/20270103160000_rollback.sql
--
-- Migration autossuficiente: NAO depende de outra migration estar aplicada para funcionar.
--   * traz, embutido e por inteiro, o bloco da 20270103130000 (#6172 - total do orcamento linha a linha):
--     coluna line_discount_amount, fn_quote_somar_itens, fn_quote_recalcular_totais,
--     fn_quote_recalcular_se_fechou, fn_quotes_recalc_subtotal_from_items, fn_qip_propagate_to_quote_items,
--     fn_quotes_recalc_no_fim, fn_quotes_calc_real_values, fn_quotes_recalc_from_header e os gatilhos
--     trg_quotes_recalc_no_fim, trg_quotes_calc_real_values, trg_quotes_recalc_real_values e
--     trg_quotes_recalc_from_header;
--   * e o desconto do item (fn_quote_items_calc_subtotal e trg_quote_items_calc_subtotal).
-- Assim, aplicada sobre a producao (onde a #6172 ainda nao esta), o orcamento fica completo:
-- o desconto do item entra no subtotal do item E no total do orcamento, com a mesma conta da tela.
-- Se as duas forem aplicadas, a ordem pode ser qualquer uma: reaplicar esta migration depois da #6172
-- repoe o desconto do item. Todas as instrucoes sao reaproveitaveis (idempotentes).
--
-- Dois defeitos antigos, medidos na producao em 2026-12-31:
--   1. discount_amount no item baixava quote_items.subtotal (fn_quote_items_calc_subtotal)
--      mas o total do orcamento era somado do bruto (fn_quotes_recalc_subtotal_from_items):
--      linha e total desencontrados na proposta.
--   2. discount_percentage no item nao entrava em conta nenhuma: gravava e nao mudava nada.
--      A trigger BEFORE so disparava para quantity/unit_price/personalization_cost/discount_amount.
--
-- Regra unica: o subtotal da linha (ja com o desconto do item, percentual tendo
-- precedencia sobre o valor) e a fonte do total do orcamento. O percentual do item
-- incide sobre quantidade x preco + gravacoes da propria linha, limitado ao bruto.
-- A conta do desconto do item entra em fn_quote_somar_itens (a mesma usada pelos
-- gatilhos de total da #6172). O desconto do orcamento (percentual do cabecalho) e
-- o frete continuam como na #6172.
--
-- Nao regrava orcamento existente: as funcoes so rodam quando o cabecalho ou um item muda.
-- Orcamentos aprovados/convertidos seguem intocados. Reaplicavel.

-- =====================================================================================================
-- Bloco 1 de 2 - desconto do item (parte que esta migration acrescenta)
-- =====================================================================================================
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
    _desconto := greatest(0, coalesce(new.discount_amount, 0));
  end if;

  new.subtotal := greatest(0, round(_bruto - least(_bruto, _desconto), 2));
  return new;
end;
$$;
revoke all on function public.fn_quote_items_calc_subtotal() from public, anon, authenticated;
grant execute on function public.fn_quote_items_calc_subtotal() to authenticated, service_role;
comment on function public.fn_quote_items_calc_subtotal() is
  'Subtotal da linha do orcamento: quantidade x preco + gravacoes, menos o desconto do item (percentual tem precedencia sobre valor, nunca passa do bruto).';

-- A trigger precisa acordar tambem quando o percentual muda (antes so o valor acordava).
drop trigger if exists trg_quote_items_calc_subtotal on public.quote_items;
create trigger trg_quote_items_calc_subtotal
  before insert or update of quantity, unit_price, personalization_cost,
                             discount_amount, discount_percentage
  on public.quote_items
  for each row execute function public.fn_quote_items_calc_subtotal();

-- =====================================================================================================
-- Bloco 2 de 2 - base da 20270103130000 (#6172 - total do orcamento linha a linha), embutida por inteiro,
-- com a soma dos itens trocada pela versao que desconta o desconto do item. Nada aqui depende de a #6172
-- ja estar aplicada; se estiver, os mesmos objetos sao reaproveitados (sem erro).
-- =====================================================================================================-- Total do orcamento calculado no banco com a mesma conta da tela.
--
-- Rollback: supabase/rollbacks/20270103130000_rollback.sql
--
-- A tela soma linha a linha: preco unitario com o acrescimo, arredondado ao centavo, x quantidade, mais cada
-- gravacao com o acrescimo, arredondada (calculateMarkedSubtotal, src/hooks/quotes/quoteHelpers.ts).
-- O banco aplicava o acrescimo sobre a soma e arredondava uma vez so: 1,01 x 7 com 13% dava 7,99, e a proposta
-- impressa somava 7,98. Quatro mudancas:
--   1. fn_quote_somar_itens: a conta num lugar so, usada pelos gatilhos.
--   2. Subtotal real vem da soma dos itens, nao mais de dividir o apresentado pelo acrescimo (so antes dos itens).
--   3. A conferencia do desconto espera todos os itens (ver "Quando recalcular").
--   4. Mudar acrescimo, desconto, frete ou total no cabecalho tambem recalcula: o valor gravado e sempre o do banco.
-- Sem acrescimo a conta e a de antes. Nao regrava orcamento existente; aprovado e convertido seguem intocados.
-- Reaplicavel.

-- Desconto que veio das linhas (percentual ou valor do item), gravado no cabecalho na mesma conta do total: e o
-- que deixa o gatilho do fim da transacao saber se, depois de o item mudar, o total gravado ainda fecha.
alter table public.quotes
  add column if not exists line_discount_amount numeric(12,2) not null default 0;
comment on column public.quotes.line_discount_amount is
  'Desconto das linhas, com acrescimo, na conta que vira total. Conferido no fim da transacao.';

-- a soma dos itens troca de assinatura: o desconto de cada linha (percentual ou valor do item) entra na conta e
-- duas colunas novas devolvem o desconto das linhas, real e apresentado. Drop + create para a versao antiga
-- nao ficar como overload.
drop function if exists public.fn_quote_somar_itens(uuid, numeric);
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
    -- mesma conta do gatilho do item (fn_quote_items_calc_subtotal): o desconto do percentual e sobre a linha
    -- inteira (produto + gravacao), limitado ao bruto; o desconto em valor e o campo discount_amount; nao existe
    -- desconto negativo. O percentual tem precedencia sobre o valor, como na tela (calculateItemDiscount).
    select i.linha_bruto as produto_real,
           i.quantity * round(i.unit_price * fator.f, 2)
             + coalesce((select round(sum(round(p.total_cost * fator.f, 2)), 2)
                           from public.quote_item_personalizations p
                          where p.quote_item_id = i.id),
                        round(coalesce(i.personalization_cost, 0) * fator.f, 2)) as produto,
           case when coalesce(i.discount_percentage, 0) > 0
                then least(i.linha_bruto, round(i.linha_bruto * least(100, greatest(0, i.discount_percentage)) / 100.0, 2))
                else least(i.linha_bruto, greatest(0, coalesce(i.discount_amount, 0))) end as desconto_real,
           least(100, greatest(0, i.discount_percentage)) as pct,
           greatest(0, coalesce(i.discount_amount, 0)) as valor
      from (
        select i.*, coalesce(i.quantity, 0) * coalesce(i.unit_price, 0) + coalesce(i.personalization_cost, 0) as linha_bruto
          from public.quote_items i
         where i.quote_id = _quote_id
      ) i
     cross join fator
  ), brutos as (
    select produto_real + desconto_real as bruto_real,
           produto,
           desconto_real,
           case when pct > 0 then round(produto * pct / 100.0, 2) else valor end as desconto_apresentado_bruto,
           pct,
           valor
      from linhas
  ), descontos as (
    select bruto_real,
           produto,
           desconto_real,
           pct,
           -- desconto do item na mesma regra dos dois lados: percentual sobre o bruto da linha, valor limitado a ele
           least(produto, round(produto * pct / 100.0, 2)) as desconto_pct_apresentado,
           least(produto, valor) as desconto_valor_apresentado
      from brutos
  )
  select count(*),
         round(coalesce(sum(greatest(0, bruto_real - desconto_real)), 0), 2),
         round(coalesce(sum(case when pct > 0 then greatest(0, produto - desconto_pct_apresentado)
                                 else greatest(0, produto - desconto_valor_apresentado) end), 0), 2),
         round(coalesce(sum(desconto_real), 0), 2),
         round(coalesce(sum(case when pct > 0 then desconto_pct_apresentado else desconto_valor_apresentado end), 0), 2)
    from descontos;
$$;
revoke all on function public.fn_quote_somar_itens(uuid, numeric) from public, anon, authenticated;
-- so o dono (gatilhos SECURITY DEFINER) e o service_role chamam a soma
grant execute on function public.fn_quote_somar_itens(uuid, numeric) to service_role;
comment on function public.fn_quote_somar_itens(uuid, numeric) is
  'Soma dos itens do orcamento, sem e com acrescimo, arredondando linha a linha como a tela, ja com o desconto do item (percentual tem precedencia sobre valor, nunca passa do bruto) e o total desse desconto.';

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
  _desc       numeric(12,2);
begin
  select * into _q from public.quotes where id = _quote_id;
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
    _desc  := case when coalesce(_linha.discount_percentage, 0) > 0
                   then round(_bruto * least(100, greatest(0, _linha.discount_percentage)) / 100.0, 2)
                   else greatest(0, coalesce(_linha.discount_amount, 0)) end;
    _soma_item := greatest(0, round(_bruto - _desc, 2));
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
revoke all on function public.fn_quote_recalcular_totais(uuid) from public, anon, authenticated;
comment on function public.fn_quote_recalcular_totais(uuid) is
  'Regrava subtotal, desconto e total do orcamento a partir dos itens. Unica conta de total do banco.';

-- Quando recalcular. Um orcamento chega em partes: cabecalho, depois item por item. Recalcular a cada item
-- comparava o desconto do orcamento inteiro com o primeiro item (R$ 150 sobre 2 itens de R$ 1.000 virava 15%) e
-- recusava desconto permitido. Agora:
--   * no meio da gravacao, so recalcula quando a soma dos itens fecha com o subtotal do cabecalho (ultimo item);
--   * no fim da transacao recalcula sempre, e as travas de desconto conferem o valor final.
create or replace function public.fn_quote_recalcular_se_fechou(_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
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
$$;
revoke all on function public.fn_quote_recalcular_se_fechou(uuid) from public, anon, authenticated;

create or replace function public.fn_quotes_recalc_subtotal_from_items()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  perform public.fn_quote_recalcular_se_fechou(coalesce(new.quote_id, old.quote_id));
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
    perform public.fn_quote_recalcular_se_fechou(q.computed_quote_id)
       from (select i.quote_id as computed_quote_id from public.quote_items i where i.id = _quote_item_id) q;
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.fn_quotes_recalc_no_fim()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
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
$$;
revoke all on function public.fn_quotes_recalc_no_fim() from public, anon, authenticated;

drop trigger if exists trg_quotes_recalc_no_fim on public.quote_items;
create constraint trigger trg_quotes_recalc_no_fim
  after insert or update or delete on public.quote_items
  deferrable initially deferred
  for each row execute function public.fn_quotes_recalc_no_fim();

drop trigger if exists trg_quotes_recalc_no_fim on public.quote_item_personalizations;
create constraint trigger trg_quotes_recalc_no_fim
  after insert or update or delete on public.quote_item_personalizations
  deferrable initially deferred
  for each row execute function public.fn_quotes_recalc_no_fim();

create or replace function public.fn_quotes_calc_real_values()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_acrescimo numeric := least(50, greatest(0, coalesce(new.negotiation_markup_percent, 0)));
  v_desconto  numeric;
  v_real      numeric := null;
  v_itens     numeric;
  v_desconto_linhas numeric;
  v_pct       numeric;
  v_soma      record;
begin
  -- A soma dos itens so vale quando fecha com o subtotal desta linha. Ao salvar, o cabecalho novo chega antes
  -- dos itens novos: comparar com os itens antigos acusaria desconto que nao existe. O real so e a soma quando
  -- o apresentado bate: gravacao lancada em tabela a parte pode fazer a conta do item e a da soma divergirem.
  select * into v_soma from public.fn_quote_somar_itens(new.id, v_acrescimo);
  v_itens := coalesce(v_soma.itens, 0);
  v_desconto_linhas := round(coalesce(v_soma.desconto_linhas_apresentado, 0), 2);

  if v_itens > 0 and v_soma.subtotal_apresentado = coalesce(new.subtotal, 0) then
    v_real := coalesce(v_soma.subtotal_real, 0);
  else
    -- a soma nao fecha com este subtotal (cabecalho chegou antes dos itens, item apagado, orcamento sem itens):
    -- o real sai do proprio subtotal dividido pelo acrescimo, e desconto de linha de item antigo nao vale aqui
    v_real := round(coalesce(new.subtotal, 0) / (1 + v_acrescimo / 100.0), 2);
    v_desconto_linhas := 0;
  end if;
  new.real_subtotal := v_real;

  -- desconto efetivo derivado no servidor: o percentual tem precedencia sobre o valor; nao existe desconto negativo
  v_desconto := case when coalesce(new.discount_percent, 0) > 0
                     then round(new.subtotal * least(100, greatest(0, new.discount_percent)) / 100.0, 2)
                     else greatest(0, coalesce(new.discount_amount, 0)) end;

  -- a taxa de agora, para o gatilho do fim da transacao saber o desconto de linha vigente
  new.line_discount_amount := v_desconto_linhas;
  v_desconto := v_desconto + v_desconto_linhas;

  -- o percentual efetivo e o desconto total (cabecalho + linhas) sobre o subtotal apresentado, para a
  -- conferencia de desconto e para a trava do vendedor: o desconto do item tambem conta na aprovacao.
  -- Desconto que cabe no acrescimo nao e desconto: o efetivo nunca fica negativo.
  v_pct := case when coalesce(v_real, 0) > 0
                then round(v_desconto / v_real * 100, 2) - v_acrescimo
                else 0 end;
  new.real_discount_percent := greatest(0, coalesce(v_pct, 0));
  -- guarda o desconto sem a parte de linha para o gatilho adiado nao somar duas vezes
  new.line_discount_amount := v_desconto_linhas;

  -- A marca pending e a solicitacao de aprovacao do gestor: vale para orcamento fechado (aprovou junto com a
  -- mudanca do item) e para rascunho que ja passou do limite. Subir o desconto efetivo (inclusive por acrescimo
  -- ou por desconto de linha) exige nova aprovacao; reduzir ou manter nao marca. Aprovar esta marca (approved)
  -- nao a mexe: a aprovacao fecha o orcamento e a marca existe para travar a mudanca seguinte. Mudanca de
  -- desconto nunca apaga uma aprovacao ou recusa ja dada. O rascunho novo acima do limite nao vira pending
  -- aqui: trg_quotes_validate_discount aplica a trava do vendedor (23514) em vez de deixar passar.
  if new.real_discount_percent > 10
     and new.status not in ('approved', 'converted')
     and (tg_op = 'INSERT'
          or new.real_discount_percent > coalesce(old.real_discount_percent, 0)) then
    -- rascunho criado ou alterado que nao passa pela trava (sem vendedor ou gestor): a solicitacao nasce aqui.
    -- Vendedor com limite e recusado por trg_quotes_validate_discount (23514) antes de gravar pending.
    if coalesce(new.discount_approval_status, '') <> 'approved'
       and coalesce(new.discount_approval_status, '') <> 'rejected'
       and new.discount_approval_status is not distinct from (case when tg_op = 'UPDATE' then old.discount_approval_status else null end) then
      new.discount_approval_status := 'pending';
    end if;
  elsif tg_op = 'UPDATE'
        and new.discount_approval_status is not distinct from old.discount_approval_status then
    -- desconto caiu para dentro do limite: a marca anterior nao fica presa
    if new.discount_approval_status = 'pending' and new.real_discount_percent <= 10 then
      new.discount_approval_status := null;
    end if;
  end if;
  -- fechou agora (aprovado ou convertido nesta transacao): o recalc do fim da transacao pode refazer a conta.
  -- Fechado em transacao anterior, o total fica como esta: editar item nao regrava valor de orcamento fechado.
  if new.status in ('approved', 'converted') and (tg_op = 'INSERT' or old.status is null or old.status not in ('approved', 'converted')) then
    perform set_config('app.quotes_fechados_tx', coalesce(current_setting('app.quotes_fechados_tx', true), '') || ',' || new.id::text, true);
  end if;
  return new;
end;
$$;
revoke all on function public.fn_quote_somar_itens(uuid, numeric) from public, anon, authenticated;
-- so o dono (gatilhos SECURITY DEFINER) e o service_role chamam a soma
grant execute on function public.fn_quote_somar_itens(uuid, numeric) to service_role;
revoke all on function public.fn_quotes_calc_real_values() from public, anon, authenticated;
-- a funcao ja era executavel por anon/authenticated em producao; revogar calava o vendedor ao salvar
grant execute on function public.fn_quotes_calc_real_values() to anon, authenticated, service_role;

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
  -- a trava do desconto so dispara em INSERT/UPDATE: confere aqui a regra do desconto sobre o total conferido
  -- orcamento fechado em transacao anterior nao passa por trava: quem fecha assim ja foi conferido
  if new.status in ('approved', 'converted') then
    return null;
  end if;
  if coalesce(new.discount_percent, 0) > 0 and new.subtotal > 0 then
    if new.discount_percent > 50 then
      raise exception 'Desconto de % nao permitido: o maximo e 50 por cento.', new.discount_percent
        using errcode = '23514';
    end if;
    -- orcamento fechado nesta transacao tambem nao volta a pending pelo desconto de linha/percentual novo
    -- (a aprovacao ja foi dada); o resto: a decisao do gestor fica gravada e so volta a pending se subir
    -- so vale para desconto antigo ja efetivo: o percentual do rascunho novo nao vira pending aqui
    if new.status not in ('approved', 'converted')
       and coalesce(new.discount_percent, 0) > 10
       and coalesce(old.discount_percent, 0) > 10
       and coalesce(new.real_discount_percent, 0) > 10
       and coalesce(new.discount_approval_status, '') not in ('approved', 'pending', 'rejected')
       and coalesce(new.discount_percent, 0) > coalesce(old.discount_percent, 0) then
      update public.quotes
         set discount_approval_status = 'pending'
       where id = new.id
         and coalesce(discount_approval_status, '') not in ('approved', 'pending', 'rejected');
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_quotes_recalc_from_header() from public, anon, authenticated;

drop trigger if exists trg_quotes_calc_real_values on public.quotes;
create trigger trg_quotes_calc_real_values
  before insert or update of subtotal, total, discount_percent, discount_amount, negotiation_markup_percent,
                             real_discount_percent, real_subtotal, status, discount_approval_status
  on public.quotes
  for each row execute function public.fn_quotes_calc_real_values();
-- o desconto do item muda real_subtotal/real_discount_percent pelo recalculo, sem tocar nas colunas do UPDATE OF
-- acima: a conta do desconto precisa passar aqui, no BEFORE, antes de trg_quotes_validate_discount
drop trigger if exists trg_quotes_recalc_real_values on public.quotes;
create trigger trg_quotes_recalc_real_values
  before update on public.quotes
  for each row execute function public.fn_quotes_calc_real_values();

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

-- =====================================================================================================
-- Conferencia final: os objetos desta migration existem depois de aplicar (inclusive sobre a producao).
-- =====================================================================================================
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
  if not exists (
    select 1 from pg_trigger
     where tgname = 'trg_quotes_recalc_no_fim'
       and tgrelid = 'public.quote_items'::regclass
       and not tgisinternal
  ) then
    raise exception 'trg_quotes_recalc_no_fim nao criada em quote_items';
  end if;
  if not exists (
    select 1 from pg_trigger
     where tgname = 'trg_quotes_recalc_from_header'
       and tgrelid = 'public.quotes'::regclass
       and not tgisinternal
  ) then
    raise exception 'trg_quotes_recalc_from_header nao criada';
  end if;
  if not exists (
    select 1 from pg_proc
     where oid = to_regprocedure('public.fn_quote_somar_itens(uuid, numeric)')
  ) then
    raise exception 'fn_quote_somar_itens(uuid, numeric) nao criada';
  end if;
  if exists (
    select 1 from pg_proc
     where pronamespace = 'public'::regnamespace
       and proname = 'fn_quote_somar_itens'
       and oid <> to_regprocedure('public.fn_quote_somar_itens(uuid, numeric)')
  ) then
    raise exception 'fn_quote_somar_itens ficou com overload antigo';
  end if;
end $$;
