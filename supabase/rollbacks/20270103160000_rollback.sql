-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de supabase/migrations/20270103160000_desconto_do_item_entra_no_total.sql
--
-- Desfaz por COMPLETO o que a 20270103160000 aplica, porque ela e autossuficiente: leva embutido
-- o bloco da 20270103130000 (total do orcamento linha a linha) e o desconto do item.
-- Volta ao corpo que esta em producao em 26/12/2026 (copiado com pg_get_functiondef):
--   * fn_quote_items_calc_subtotal: corpo de producao, sem SECURITY DEFINER, search_path
--     pg_catalog, public, e a trigger com as colunas de antes (sem discount_percentage);
--   * fn_quote_somar_itens, fn_quotes_recalc_subtotal_from_items, fn_qip_propagate_to_quote_items,
--     fn_quotes_calc_real_values: corpo de producao, gatilhos e grants de producao;
--   * retira fn_quote_recalcular_totais, fn_quote_recalcular_se_fechou, fn_quotes_recalc_no_fim,
--     fn_quotes_recalc_from_header, a coluna line_discount_amount e os gatilhos novos.
-- Com a 20270103130000 nao aplicada (a producao ate 26/12/2026), este e o estado de antes.
-- Nao regrava orcamento.
drop trigger if exists trg_quotes_recalc_from_header on public.quotes;
drop trigger if exists trg_quotes_recalc_real_values on public.quotes;
drop function if exists public.fn_quotes_recalc_from_header();
drop trigger if exists trg_quotes_recalc_no_fim on public.quote_items;
drop trigger if exists trg_quotes_recalc_no_fim on public.quote_item_personalizations;
drop function if exists public.fn_quotes_recalc_no_fim();

-- orcamento gravado em duas partes (cabecalho e depois itens): quando a soma dos itens vai mudar, o subtotal e o
-- desconto do cabecalho esperam a transacao inteira. Total igual ao que ja esta gravado nao muda a linha.
create or replace function public.fn_quotes_espera_os_itens()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  _q        public.quotes%rowtype;
  _real     numeric(12,2);
  _subtotal numeric(12,2);
  _desconto numeric(12,2);
  _pct      numeric(5,2);
  _tem_item boolean;
begin
  select * into _q from public.quotes where id = new.id;
  if not found or _q.status in ('approved', 'converted') then
    return null;
  end if;
  select coalesce(sum(coalesce(i.subtotal, i.quantity * i.unit_price) + coalesce(i.personalization_cost, 0)), 0),
         count(*) > 0
    into _real, _tem_item
    from public.quote_items i where i.quote_id = new.id;
  if not _tem_item then
    return null;
  end if;
  _subtotal := case when coalesce(_q.negotiation_markup_percent, 0) > 0
                    then _real * (1 + coalesce(_q.negotiation_markup_percent, 0) / 100.0) else _real end;
  _desconto := case when coalesce(_q.discount_percent, 0) > 0
                    then round(_subtotal * _q.discount_percent / 100.0, 2)
                    else coalesce(_q.discount_amount, 0) end;
  _pct := case when _subtotal > 0 and coalesce(_q.discount_percent, 0) = 0 and coalesce(_q.discount_amount, 0) > 0
               then least(100, round(_q.discount_amount / _subtotal * 100, 2)) else _q.discount_percent end;
  update public.quotes
     set subtotal = _subtotal,
         real_subtotal = _real,
         discount_amount = _desconto,
         discount_percent = _pct,
         updated_at = now()
   where id = new.id
     and (subtotal is distinct from _subtotal
       or real_subtotal is distinct from _real
       or discount_amount is distinct from _desconto
       or discount_percent is distinct from _pct);
  return null;
end;
$$;
revoke all on function public.fn_quotes_espera_os_itens() from public, anon, authenticated;

drop trigger if exists trg_quotes_espera_os_itens on public.quotes;
create constraint trigger trg_quotes_espera_os_itens
  after insert or update of subtotal, discount_percent, discount_amount on public.quotes
  deferrable initially deferred
  for each row execute function public.fn_quotes_espera_os_itens();

-- a travas de desconto conferem no fim da transacao; se um dos lados do desconto foi preenchido e o outro nao,
-- alinha os dois. Valor igual ao que ja esta gravado nao e alteracao nenhuma.
create or replace function public.fn_quotes_desconto_coerente()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  _pct numeric(5,2);
  _val numeric(12,2);
begin
  _pct := nullif(coalesce(new.discount_percent, 0), 0);
  _val := nullif(coalesce(new.discount_amount, 0), 0);
  if _pct is not null and _val is null then
    new.discount_amount := round(coalesce(new.subtotal, 0) * _pct / 100.0, 2);
  elsif _val is not null and _pct is null then
    new.discount_percent := case when coalesce(new.subtotal, 0) > 0
                                 then least(100, round(_val / new.subtotal * 100, 2)) else 0 end;
  end if;
  return new;
end;
$$;
revoke all on function public.fn_quotes_desconto_coerente() from public, anon, authenticated;

drop trigger if exists trg_quotes_desconto_coerente on public.quotes;
create constraint trigger trg_quotes_desconto_coerente
  after insert or update of subtotal, discount_percent, discount_amount on public.quotes
  deferrable initially deferred
  for each row when (coalesce(new.discount_percent, 0) > 0 or coalesce(new.discount_amount, 0) > 0)
  execute function public.fn_quotes_desconto_coerente();

-- no fim da transacao, a taxa do desconto e a do subtotal ja sao as definitivas: regrava o desconto com ela.
-- fn_quotes_validate_discount so dispara em INSERT/UPDATE, entao a correcao passa limpa.
create or replace function public.fn_quotes_desconto_fecha()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  update public.quotes q
     set discount_amount = case
           when coalesce(q.discount_percent, 0) > 0 then round(q.subtotal * q.discount_percent / 100.0, 2)
           else least(q.subtotal, greatest(0, coalesce(q.discount_amount, 0))) end
   where q.id = new.id
     and q.discount_amount is distinct from case
           when coalesce(q.discount_percent, 0) > 0 then round(q.subtotal * q.discount_percent / 100.0, 2)
           else least(q.subtotal, greatest(0, coalesce(q.discount_amount, 0))) end;

  -- regra do dono: acima de 10% pede aprovacao, no cabecalho ou na linha
  if coalesce(new.real_discount_percent, 0) > 10 or coalesce(new.discount_percent, 0) > 10 then
    update public.quotes
       set discount_approval_status = 'pending'
     where id = new.id
       and coalesce(discount_approval_status, '') not in ('approved', 'pending');
  end if;
  return null;
end;
$$;
revoke all on function public.fn_quotes_desconto_fecha() from public, anon, authenticated;

drop trigger if exists trg_quotes_desconto_fecha on public.quotes;
create constraint trigger trg_quotes_desconto_fecha
  after insert or update of subtotal, discount_percent, discount_amount on public.quotes
  deferrable initially deferred
  for each row when (coalesce(new.discount_percent, 0) > 0 or coalesce(new.discount_amount, 0) > 0)
  execute function public.fn_quotes_desconto_fecha();

CREATE OR REPLACE FUNCTION public.fn_quotes_recalc_subtotal_from_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _quote_id uuid;
  _quote_status text;
  _markup numeric;
  _disc_amount_db numeric;
  _disc_pct numeric;
  _ship_type text;
  _ship_cost numeric;
  _real_subtotal numeric(12,2);
  _new_subtotal numeric(12,2);
  _ship_value numeric(12,2);
  _disc_value numeric(12,2);
  _new_total numeric(12,2);
BEGIN
  _quote_id := COALESCE(NEW.quote_id, OLD.quote_id);
  IF _quote_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  SELECT
    status,
    LEAST(50, GREATEST(0, COALESCE(negotiation_markup_percent, 0))),
    COALESCE(discount_amount, 0),
    COALESCE(discount_percent, 0),
    shipping_type,
    COALESCE(shipping_cost, 0)
  INTO _quote_status, _markup, _disc_amount_db, _disc_pct, _ship_type, _ship_cost
  FROM public.quotes WHERE id = _quote_id;

  -- Nao mexer em quotes aprovados/convertidos (imutaveis)
  IF _quote_status IN ('approved', 'converted') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- REAL: soma pura dos itens (sem markup)
  SELECT COALESCE(SUM(quantity * unit_price + COALESCE(personalization_cost, 0)), 0)
  INTO _real_subtotal
  FROM public.quote_items
  WHERE quote_id = _quote_id;

  -- APRESENTADO ao cliente: aplica markup
  _new_subtotal := ROUND(_real_subtotal * (1 + _markup / 100.0), 2);

  -- DESCONTO: discount_percent tem prioridade (espelha logica do frontend)
  IF _disc_pct > 0 THEN
    _disc_value := ROUND(_new_subtotal * (_disc_pct / 100.0), 2);
  ELSE
    _disc_value := _disc_amount_db;
  END IF;

  -- FRETE: somente 'fob_pre' (pré-negociado com custo) entra no total.
  -- Alinhado ao frontend (calculateQuoteTotals): cif/fob/null não somam.
  _ship_value := CASE WHEN _ship_type = 'fob_pre' THEN _ship_cost ELSE 0 END;

  -- TOTAL final: o desconto nao reduz o total abaixo de zero
  _new_total := GREATEST(0, _new_subtotal - _disc_value) + _ship_value;

  -- orcamento sem itens nao tem o que recalcular: o total e o desconto ja gravados ficam (editar subtotal
  -- a mao continua valendo). Com itens, a conta e sempre conferida e so grava quando ha diferenca.
  IF NOT EXISTS (SELECT 1 FROM public.quote_items WHERE quote_id = _quote_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- UPDATE apenas se mudou (evita loop com trigger BEFORE em quotes)
  UPDATE public.quotes
  SET subtotal = _new_subtotal,
      total = _new_total,
      discount_amount = _disc_value,
      updated_at = now()
  WHERE id = _quote_id
    AND (subtotal IS DISTINCT FROM _new_subtotal
      OR total IS DISTINCT FROM _new_total
      OR discount_amount IS DISTINCT FROM _disc_value);

  RETURN COALESCE(NEW, OLD);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_qip_propagate_to_quote_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _quote_item_id uuid;
  _new_personalization_cost numeric(12,2);
BEGIN
  _quote_item_id := COALESCE(NEW.quote_item_id, OLD.quote_item_id);
  
  SELECT COALESCE(SUM(total_cost), 0) INTO _new_personalization_cost
  FROM public.quote_item_personalizations
  WHERE quote_item_id = _quote_item_id;
  
  UPDATE public.quote_items 
  SET personalization_cost = _new_personalization_cost,
      has_personalization = (_new_personalization_cost > 0),
      updated_at = now()
  WHERE id = _quote_item_id
    AND personalization_cost IS DISTINCT FROM _new_personalization_cost;
  
  RETURN COALESCE(NEW, OLD);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_quotes_calc_real_values()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_markup numeric;
  v_effective_discount numeric;
BEGIN
  -- Cópia local clampada usada APENAS como divisor defensivo (não regrava a coluna).
  -- A faixa válida é garantida pelo CHECK valid_negotiation_markup_range ([0,50]):
  -- valores fora de faixa são rejeitados pelo constraint (fail-loud), não silenciados.
  v_markup := LEAST(50, GREATEST(0, COALESCE(NEW.negotiation_markup_percent, 0)));

  IF v_markup > 0 THEN
    NEW.real_subtotal := ROUND(NEW.subtotal / (1 + v_markup / 100.0), 2);
  ELSE
    NEW.real_subtotal := NEW.subtotal;
  END IF;

  -- Desconto efetivo derivado no servidor (não confia no cliente):
  -- se há percentual, ele tem precedência e é convertido sobre o subtotal apresentado;
  -- caso contrário usa o valor absoluto. Fecha o gap onde discount_percent setado
  -- com discount_amount=0 zerava o real_discount_percent e burlava a alçada.
  IF COALESCE(NEW.discount_percent, 0) > 0 THEN
    v_effective_discount := ROUND(NEW.subtotal * NEW.discount_percent / 100.0, 2);
  ELSE
    v_effective_discount := COALESCE(NEW.discount_amount, 0);
  END IF;

  IF NEW.real_subtotal > 0 THEN
    NEW.real_discount_percent := ROUND(
      ((NEW.real_subtotal - (NEW.subtotal - v_effective_discount)) / NEW.real_subtotal) * 100,
      2
    );
  ELSE
    NEW.real_discount_percent := 0;
  END IF;

  RETURN NEW;
END
$function$
;

-- Restaura o gatilho do subtotal do item no texto e na lista de colunas de producao
-- (conferido com pg_get_functiondef em 2026-12-31).
CREATE OR REPLACE FUNCTION public.fn_quote_items_calc_subtotal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO pg_catalog, public
AS $function$
BEGIN
  NEW.subtotal := COALESCE(NEW.quantity, 0) * COALESCE(NEW.unit_price, 0)
                + COALESCE(NEW.personalization_cost, 0)
                - COALESCE(NEW.discount_amount, 0);
  RETURN NEW;
END $function$
;
revoke all on function public.fn_quote_items_calc_subtotal() from public;
grant all on function public.fn_quote_items_calc_subtotal() to service_role, authenticated;
drop trigger if exists trg_quote_items_calc_subtotal on public.quote_items;
create trigger trg_quote_items_calc_subtotal
  before insert or update of quantity, unit_price, personalization_cost, discount_amount
  on public.quote_items
  for each row execute function public.fn_quote_items_calc_subtotal();
drop function if exists public.fn_quote_recalcular_se_fechou(uuid);
drop function if exists public.fn_quote_recalcular_totais(uuid);
drop function if exists public.fn_quote_somar_itens(uuid, numeric);

-- a funcao antiga chamava fn_quote_recalcular_se_fechou (que a migration criou e o desfazer apaga): o desfazer
-- devolve o corpo de producao sem essa chamada, para o desfazer nao quebrar a gravacao de itens
CREATE OR REPLACE FUNCTION public.fn_quotes_recalc_subtotal_from_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _quote_id uuid;
  _quote_status text;
  _markup numeric;
  _disc_amount_db numeric;
  _disc_pct numeric;
  _ship_type text;
  _ship_cost numeric;
  _real_subtotal numeric(12,2);
  _new_subtotal numeric(12,2);
  _ship_value numeric(12,2);
  _disc_value numeric(12,2);
  _new_total numeric(12,2);
BEGIN
  _quote_id := COALESCE(NEW.quote_id, OLD.quote_id);
  IF _quote_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  SELECT
    status,
    LEAST(50, GREATEST(0, COALESCE(negotiation_markup_percent, 0))),
    COALESCE(discount_amount, 0),
    COALESCE(discount_percent, 0),
    shipping_type,
    COALESCE(shipping_cost, 0)
  INTO _quote_status, _markup, _disc_amount_db, _disc_pct, _ship_type, _ship_cost
  FROM public.quotes WHERE id = _quote_id;

  IF _quote_status IN ('approved', 'converted') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(quantity * unit_price + COALESCE(personalization_cost, 0)), 0)
  INTO _real_subtotal
  FROM public.quote_items
  WHERE quote_id = _quote_id;

  _new_subtotal := ROUND(_real_subtotal * (1 + _markup / 100.0), 2);

  IF _disc_pct > 0 THEN
    _disc_value := ROUND(_new_subtotal * (_disc_pct / 100.0), 2);
  ELSE
    _disc_value := _disc_amount_db;
  END IF;

  _ship_value := CASE WHEN _ship_type = 'fob_pre' THEN _ship_cost ELSE 0 END;

  _new_total := GREATEST(0, _new_subtotal - _disc_value) + _ship_value;

  IF NOT EXISTS (SELECT 1 FROM public.quote_items WHERE quote_id = _quote_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  UPDATE public.quotes
  SET subtotal = _new_subtotal,
      total = _new_total,
      discount_amount = _disc_value,
      updated_at = now()
  WHERE id = _quote_id
    AND (subtotal IS DISTINCT FROM _new_subtotal
      OR total IS DISTINCT FROM _new_total
      OR discount_amount IS DISTINCT FROM _disc_value);

  RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- a migration revogava EXECUTE de anon/authenticated; o desfazer devolve como estava em producao (conferido no
-- baseline de 20270102145000): fn_quote_items_calc_subtotal e fn_quotes_recalc_subtotal_from_items eram de
-- service_role + authenticated; fn_quotes_calc_real_values era de service_role + authenticated + anon.
drop trigger if exists trg_quotes_calc_real_values on public.quotes;
create trigger trg_quotes_calc_real_values
  before insert or update of subtotal, discount_amount, negotiation_markup_percent
  on public.quotes
  for each row execute function public.fn_quotes_calc_real_values();
revoke all on function public.fn_quotes_calc_real_values() from public;
grant all on function public.fn_quotes_calc_real_values() to service_role, authenticated, anon;
revoke all on function public.fn_quote_items_calc_subtotal() from public;
grant all on function public.fn_quote_items_calc_subtotal() to service_role, authenticated;
revoke all on function public.fn_quotes_recalc_subtotal_from_items() from public;
grant all on function public.fn_quotes_recalc_subtotal_from_items() to service_role, authenticated;
-- o gatilho que chama esta funcao so dispara em INSERT/UPDATE; ao apagar o ultimo item ele nao rodava e o
-- orcamento continuava cobrando
drop trigger if exists trg_quotes_recalc_from_items on public.quote_items;
create trigger trg_quotes_recalc_from_items
  after insert or update or delete on public.quote_items
  for each row execute function public.fn_quotes_recalc_subtotal_from_items();
-- a coluna de conferencia nasce na migration e some no desfazer (os valores das funcoes antigas ja voltaram acima)
alter table public.quotes drop column if exists line_discount_amount;
drop trigger if exists trg_quotes_espera_os_itens on public.quotes;
drop trigger if exists trg_quotes_desconto_coerente on public.quotes;
drop trigger if exists trg_quotes_desconto_fecha on public.quotes;
drop function if exists public.fn_quotes_espera_os_itens();
drop function if exists public.fn_quotes_desconto_coerente();
drop function if exists public.fn_quotes_desconto_fecha();

-- Conferencia final do desfazer: o que a migration criou sumiu e o que existia em producao voltou.
do $$
begin
  if to_regclass('public.quote_items') is not null
     and exists (select 1 from pg_attribute
                  where attrelid = 'public.quotes'::regclass and attname = 'line_discount_amount' and not attisdropped) then
    raise exception 'line_discount_amount ainda existe depois do rollback';
  end if;
  if to_regprocedure('public.fn_quote_recalcular_totais(uuid)') is not null
     or to_regprocedure('public.fn_quote_recalcular_se_fechou(uuid)') is not null
     or to_regprocedure('public.fn_quote_somar_itens(uuid, numeric)') is not null then
    raise exception 'funcoes novas da migration ainda existem depois do rollback';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_quote_items_calc_subtotal'
                  and tgrelid = 'public.quote_items'::regclass and not tgisinternal) then
    raise exception 'trg_quote_items_calc_subtotal nao foi restaurada pelo rollback';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_quotes_recalc_from_items'
                  and tgrelid = 'public.quote_items'::regclass and not tgisinternal) then
    raise exception 'trg_quotes_recalc_from_items nao foi restaurada pelo rollback';
  end if;
  if exists (select 1 from pg_trigger where tgname = 'trg_quotes_recalc_no_fim' and not tgisinternal)
     or exists (select 1 from pg_trigger where tgname = 'trg_quotes_recalc_from_header' and not tgisinternal)
     or exists (select 1 from pg_trigger where tgname = 'trg_quotes_recalc_real_values' and not tgisinternal) then
    raise exception 'gatilhos da migration ainda existem depois do rollback';
  end if;
end $$;
commit;
