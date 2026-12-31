-- Rollback de 20270103100100_regras_comerciais_do_orcamento.sql
-- Volta a: sem teto de validade, sem pedido minimo, limite do vendedor em 0% ate alguem definir.
-- Os parametros gravados na tela se perdem; a trilha continua em admin_audit_log.

drop function if exists public.quote_margin_alert(uuid);

drop trigger if exists trg_quotes_min_order_update on public.quotes;
drop trigger if exists trg_quotes_min_order_insert on public.quotes;
drop function if exists public.fn_quotes_min_order();

drop trigger if exists trg_quotes_max_validity on public.quotes;
drop function if exists public.fn_quotes_max_validity();

drop trigger if exists trg_seller_discount_limit_default on public.seller_discount_limits;
drop function if exists public.fn_seller_discount_limit_default();

do $rb$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'seller_discount_limits'
                and column_name = 'uses_default') then
    execute 'update public.seller_discount_limits set max_discount_percent = 0 where uses_default';
  end if;
end;
$rb$;
alter table public.seller_discount_limits drop column if exists uses_default;
update public.seller_discount_limits set approval_required_above = 10 where approval_required_above is null;
alter table public.seller_discount_limits alter column approval_required_above set default 10.0;

create or replace function public.fn_ensure_seller_discount_limit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.role = 'vendedor'::public.app_role then
    insert into public.seller_discount_limits (user_id, max_discount_percent, set_by, notes)
    values (
      new.user_id,
      0,
      coalesce(new.granted_by, new.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2). Admin deve configurar valor real.'
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$;

drop table if exists public.quote_commercial_rules;
drop function if exists public.fn_propagate_default_discount();
drop function if exists public.fn_quote_commercial_rules_stamp();
-- a validade vive em quote_commercial_rules, que esta DROP abaixo.
