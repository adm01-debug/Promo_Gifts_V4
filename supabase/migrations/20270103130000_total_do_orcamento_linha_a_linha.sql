-- Total do orcamento calculado no banco com a mesma conta da tela.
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

-- a soma dos itens ganhou duas colunas: troca a funcao, nao altera a existente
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
    -- desconto de linha e o desconto do proprio item (percentual ou valor), nao a diferenca entre
    -- apresentado e real: essa diferenca e o acrescimo, que nao e desconto
    select round(i.quantity * i.unit_price * least(100, greatest(0, coalesce(i.discount_percentage, 0))) / 100.0, 2)
             + coalesce(i.discount_amount, 0) as desconto_item,
           coalesce(i.subtotal, i.quantity * i.unit_price) as produto_real,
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
         round(coalesce(sum(produto + gravacao), 0), 2),
         round(coalesce(sum(coalesce(desconto_item, 0)), 0), 2),
         round(coalesce(sum(round(coalesce(desconto_item, 0) * fator.f, 2)), 0), 2)
    from linhas cross join fator;
$$;
revoke all on function public.fn_quote_somar_itens(uuid, numeric) from public, anon, authenticated;
comment on function public.fn_quote_somar_itens(uuid, numeric) is
  'Soma dos itens do orcamento, sem e com acrescimo, arredondando linha a linha como a tela, e o desconto dos itens.';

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
  -- orcamento fechado com a conta certa fica como esta; fechado com total de antes e refeito (aprovou junto
  -- com a mudanca do item); o resto e sempre recalculado
  if not found then
    return;
  end if;

  select s.subtotal_real, s.subtotal_apresentado into _real, _subtotal
    from public.fn_quote_somar_itens(_quote_id, _q.negotiation_markup_percent) s;
  if _q.status in ('approved', 'converted')
     and _q.subtotal is not distinct from round(coalesce(_subtotal, 0), 2) then
    return;
  end if;

  -- o percentual tem prioridade sobre o valor, como na tela
  _desconto := case when coalesce(_q.discount_percent, 0) > 0
                    then round(_subtotal * _q.discount_percent / 100.0, 2)
                    else coalesce(_q.discount_amount, 0) end;
  -- so o frete pre-negociado entra no total
  _frete := case when _q.shipping_type = 'fob_pre' then greatest(0, coalesce(_q.shipping_cost, 0)) else 0 end;

  -- cabecalho e itens na mesma transacao: a soma dos itens manda no subtotal (o cabecalho chegou antes dos itens);
  -- fn_quotes_recalc_from_header so roda com tudo gravado e confere se o desconto do cabecalho fecha com o novo subtotal
  if _q.status not in ('approved', 'converted') and _real is not null then
    update public.quotes
       set real_subtotal = _real,
           updated_at = now()
     where id = _quote_id
       and real_subtotal is distinct from _real;
  end if;  update public.quotes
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
  if exists (
    select 1
      from public.quotes q
     cross join lateral public.fn_quote_somar_itens(q.id, q.negotiation_markup_percent) s
     where q.id = _quote_id and s.itens > 0 and s.subtotal_apresentado = q.subtotal
       and s.desconto_linhas_apresentado is not distinct from q.line_discount_amount
  ) then
    perform public.fn_quote_recalcular_totais(_quote_id);
  end if;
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
    perform public.fn_quote_recalcular_se_fechou(i.quote_id)
       from public.quote_items i where i.id = _quote_item_id;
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
  _frete    numeric(12,2);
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
    select s.subtotal_real, s.subtotal_apresentado into _real, _subtotal
      from public.fn_quote_somar_itens(_quote_id, _q.negotiation_markup_percent) s;
    _desconto := case when coalesce(_q.discount_percent, 0) > 0
                      then round(_subtotal * _q.discount_percent / 100.0, 2)
                      else coalesce(_q.discount_amount, 0) end;
    _frete := case when _q.shipping_type = 'fob_pre' then greatest(0, coalesce(_q.shipping_cost, 0)) else 0 end;
    if _q.subtotal is distinct from _subtotal
       or _q.discount_amount is distinct from _desconto
       or _q.total is distinct from _subtotal - _desconto + _frete
       or _q.real_subtotal is distinct from _real then
      perform public.fn_quote_recalcular_totais(_quote_id);
    end if;
    return null;
  end if;

  -- orcamento aberto com o total ainda so no cabecalho da tela: nao regrava os valores do cabecalho
  if exists (
    select 1
      from public.quotes q
     cross join lateral public.fn_quote_somar_itens(q.id, q.negotiation_markup_percent) s
     where q.id = _quote_id
       and (q.subtotal is distinct from s.subtotal_apresentado
         or q.real_subtotal is distinct from s.subtotal_real)
  ) then
    perform public.fn_quote_recalcular_totais(_quote_id);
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
  v_real      numeric;
  v_itens     numeric;
  v_desconto_linhas numeric;
  v_pct       numeric;
begin
  -- A soma dos itens so vale quando fecha com o subtotal desta linha. Ao salvar, o cabecalho novo chega antes
  -- dos itens novos: comparar com os itens antigos acusaria desconto que nao existe. O real so e a soma quando
  -- o apresentado bate: gravacao lancada em tabela a parte pode fazer a conta do item e a da soma divergirem.
  if tg_op = 'UPDATE' then
    select s.subtotal_real into v_real
      from public.fn_quote_somar_itens(new.id, v_acrescimo) s
     where s.itens > 0 and s.subtotal_apresentado = new.subtotal;
  end if;
  new.real_subtotal := coalesce(v_real, new.real_subtotal, new.subtotal);

  -- desconto efetivo derivado no servidor: o percentual tem precedencia sobre o valor
  v_desconto := case when coalesce(new.discount_percent, 0) > 0
                     then round(new.subtotal * new.discount_percent / 100.0, 2)
                     else coalesce(new.discount_amount, 0) end;

  -- a taxa de agora, para o gatilho do fim da transacao saber o desconto de linha vigente
  new.line_discount_amount := round(coalesce((select s.desconto_linhas_apresentado
                                                from public.fn_quote_somar_itens(new.id, v_acrescimo) s), 0), 2);

  v_desconto := v_desconto + greatest(0, coalesce(new.line_discount_amount, 0));

  -- o percentual efetivo e o desconto total (cabecalho + linhas) sobre o subtotal apresentado
  v_pct := case when new.subtotal > 0 then least(100, round(v_desconto / new.subtotal * 100, 2)) else 0 end;
  -- desconto negativo nao existe: vira zero (a trava de desconto compara este numero com o limite do vendedor)
  new.real_discount_percent := greatest(0, coalesce(v_pct, 0));

  -- a trava do desconto compara o percentual do cabecalho com o limite do vendedor; desconto que so existe na
  -- linha nao chega ao gatilho do fim da transacao, entao a marca de aprovacao pendente entra aqui, antes da
  -- trava (a ordem dos gatilhos BEFORE e alfabetica: trg_quotes_calc_real_values < trg_quotes_validate_discount)
  if new.real_discount_percent > 10 then
    new.discount_approval_status := coalesce(nullif(new.discount_approval_status, 'approved'), 'pending');
  end if;
  return new;
end;
$$;
grant execute on function public.fn_quote_somar_itens(uuid, numeric) to anon, authenticated, service_role;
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
  if coalesce(new.discount_percent, 0) > 0 and new.subtotal > 0 then
    if new.discount_percent > 50 then
      raise exception 'Desconto de % nao permitido: o maximo e 50 por cento.', new.discount_percent
        using errcode = '23514';
    end if;
    if coalesce(new.discount_percent, 0) > 10 then
      update public.quotes
         set discount_approval_status = 'pending'
       where id = new.id
         and coalesce(discount_approval_status, '') not in ('approved', 'pending');
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_quotes_recalc_from_header() from public, anon, authenticated;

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
  if coalesce(new.discount_percent, 0) > 0 and new.subtotal > 0 then
    if new.discount_percent > 50 then
      raise exception 'Desconto de % nao permitido: o maximo e 50 por cento.', new.discount_percent
        using errcode = '23514';
    end if;
    if coalesce(new.discount_percent, 0) > 10 then
      update public.quotes
         set discount_approval_status = 'pending'
       where id = new.id
         and coalesce(discount_approval_status, '') not in ('approved', 'pending');
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_quotes_recalc_from_header() from public, anon, authenticated;

drop trigger if exists trg_quotes_calc_real_values on public.quotes;
create trigger trg_quotes_calc_real_values
  before insert or update of subtotal, total, discount_amount, negotiation_markup_percent, real_discount_percent
  on public.quotes
  for each row execute function public.fn_quotes_calc_real_values();
-- a conta do desconto da linha (fn_quote_recalcular_totais) passa por aqui antes da trava do desconto,
-- independente da coluna que mudou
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
