-- Rollback de 20270103100000_regras_comerciais_do_orcamento.sql
-- Devolve o banco ao estado anterior: sem a tabela de parametros, sem os gatilhos de
-- validade/pedido minimo e sem o aviso de margem. O que a migration fez em DADOS
-- (approval_required_above = null onde era 10; uses_default = true nos limites 0%
-- automaticos) nao e reversivel sem inventar informacao: a linha original so existe
-- em quote_commercial_rules_historico/auditoria. Nada aqui apaga linha de negocio.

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
drop trigger if exists trg_propagate_default_discount on public.quote_commercial_rules;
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
begin
  if new.role = 'vendedor'::public.app_role then
    insert into public.seller_discount_limits (user_id, max_discount_percent, set_by, notes)
    values (
      new.user_id,
      0,
      coalesce(new.granted_by, new.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2).'
    )
    on conflict (user_id) do nothing;
  end if;
  return null;
end;
$function$;

alter table public.seller_discount_limits
  drop column if exists uses_default;

alter table public.seller_discount_limits
  alter column approval_required_above set default 10;

-- 4) a tabela de parametros ---------------------------------------------------
drop trigger if exists trg_audit_quote_commercial_rules on public.quote_commercial_rules;
drop trigger if exists trg_quote_commercial_rules_stamp on public.quote_commercial_rules;
drop table if exists public.quote_commercial_rules;
drop function if exists public.fn_quote_commercial_rules_stamp();

commit;
