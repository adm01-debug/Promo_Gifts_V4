-- Rollback de 20270103100000_regras_comerciais_do_orcamento.sql
-- Devolve o comportamento anterior: sem os gatilhos de validade/pedido minimo, sem o aviso de
-- margem e com os limites automaticos de volta a 0%. Parametro alterado pela gestao fica: a
-- tabela so sai se ainda estiver com os valores iniciais. Nao volta: approval_required_above =
-- null onde era 10 (nada marca quais linhas eram). Nada aqui apaga linha de negocio.

begin;

-- 1) gatilhos que conferem regra no banco -------------------------------------
drop trigger if exists trg_quotes_min_order_update on public.quotes;
drop trigger if exists trg_quotes_min_order_insert on public.quotes;
drop function if exists public.fn_quotes_min_order();

drop trigger if exists trg_quotes_max_validity on public.quotes;
drop function if exists public.fn_quotes_max_validity();

-- 2) aviso de margem ----------------------------------------------------------
drop function if exists public.quote_margin_alert(uuid);

-- 3) desconto padrao propagado ------------------------------------------------
do $rb$
begin
  -- no Supabase, drop trigger if exists falha quando a tabela ja saiu
  if to_regclass('public.quote_commercial_rules') is not null then
    drop trigger if exists trg_propagate_default_discount on public.quote_commercial_rules;
  end if;
end;
$rb$;
drop function if exists public.fn_propagate_default_discount();

drop trigger if exists trg_seller_discount_limit_default on public.seller_discount_limits;
drop function if exists public.fn_seller_discount_limit_default();

-- fn_ensure_seller_discount_limit volta a nascer com 0% e sem uses_default
create or replace function public.fn_ensure_seller_discount_limit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  IF NEW.role = 'vendedor'::public.app_role THEN
    INSERT INTO public.seller_discount_limits (user_id, max_discount_percent, set_by, notes)
    VALUES (
      NEW.user_id,
      0,
      COALESCE(NEW.granted_by, NEW.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2). Admin deve configurar valor real.'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

-- quem estava em 0% automatico volta a 0% antes de sumir a marca uses_default
do $rb$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'seller_discount_limits'
                and column_name = 'uses_default') then
    update public.seller_discount_limits
       set max_discount_percent = 0
     where uses_default
       and notes like 'Limite criado automaticamente quando user virou vendedor (A1-2)%';
  end if;
end;
$rb$;

alter table public.seller_discount_limits
  drop column if exists uses_default;

alter table public.seller_discount_limits
  alter column approval_required_above set default 10;

-- 4) a tabela de parametros: so sai se ninguem alterou os valores iniciais ---
do $rb$
declare
  v_alterado boolean;
begin
  if to_regclass('public.quote_commercial_rules') is not null then
    lock table public.quote_commercial_rules in access exclusive mode;
    execute 'select exists (select 1 from public.quote_commercial_rules
              where (default_discount_percent, min_order_value, min_order_mode)
                    is distinct from (10, 3500, ''avisar''))' into v_alterado;
    if v_alterado then
      raise notice 'quote_commercial_rules mantida: ha parametro alterado pela gestao';
      revoke update (default_discount_percent, min_order_value, min_order_mode)
        on public.quote_commercial_rules from authenticated;
      return;
    end if;
    drop table public.quote_commercial_rules;
  end if;
  drop function if exists public.fn_quote_commercial_rules_stamp();
end;
$rb$;

commit;
