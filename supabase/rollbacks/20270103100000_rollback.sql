-- Rollback de 20270103100000_regras_comerciais_do_orcamento.sql
-- Devolve o banco ao estado anterior: sem a tabela de parametros, sem os gatilhos de
-- validade/pedido minimo e sem o aviso de margem.
--
-- E223 (31/12/2026) — o desfazer dos DADOS passou a ser verdadeiro: a migration guarda
-- a foto das linhas que muda em public.seller_discount_limits_antes_20270103100000
-- (max_discount_percent, uses_default, approval_required_above). Aqui a linha volta ao
-- valor guardado, e so onde ninguem mexeu depois (o valor atual tem que ser exatamente
-- o que a migration gravou). Quem foi alterado depois fica como esta: nao se inventa
-- informacao nem se sobrescreve decisao de pessoa.
-- Nada aqui apaga linha de negocio.

begin;

-- 1) gatilho que impoe o padrao geral sai PRIMEIRO (senao ele reescreve o valor
--    restaurado). O resto dos gatilhos vem depois da restauracao.
drop trigger if exists trg_seller_discount_limit_default on public.seller_discount_limits;

-- 2) desfazer os DADOS pela foto guardada --------------------------------------
do $$
declare
  v_voltou integer := 0;
begin
  if to_regclass('public.seller_discount_limits_antes_20270103100000') is null then
    raise notice 'E223: sem foto de antes (migration nao rodou por aqui); nada a restaurar';
    return;
  end if;

  -- max_discount_percent/uses_default: volta quem ainda esta no estado que a migration deixou
  update public.seller_discount_limits l
     set max_discount_percent = a.max_discount_percent,
         uses_default = a.uses_default_antes
    from public.seller_discount_limits_antes_20270103100000 a
   where a.user_id = l.user_id
     and a.uses_default_antes = false
     and l.uses_default = true
     and l.max_discount_percent is not distinct from a.max_discount_percent;
  get diagnostics v_voltou = row_count;
  raise notice 'E223: % limite(s) de desconto voltaram ao valor de antes', v_voltou;

  -- approval_required_above: volta o 10 de quem continua nulo e tinha 10
    -- approval_required_above: volta o valor de antes de quem continua nulo.
  -- Nao sobrescreve teto definido por pessoa depois da migration: se ela gravou
  -- um teto, o campo nao esta nulo e a linha nao e tocada.
  update public.seller_discount_limits l
     set approval_required_above = a.approval_required_above_antes
    from public.seller_discount_limits_antes_20270103100000 a
   where a.user_id = l.user_id
     and a.approval_required_above_antes is not null
     and l.approval_required_above is null;
  get diagnostics v_voltou = row_count;
  raise notice 'E223: % teto(s) de aprovacao voltaram ao valor de antes', v_voltou;
end $$;

-- 3) gatilhos que conferem regra no banco -------------------------------------
drop trigger if exists trg_quotes_min_order_update on public.quotes;
drop trigger if exists trg_quotes_min_order_insert on public.quotes;
drop function if exists public.fn_quotes_min_order();

drop trigger if exists trg_quotes_max_validity on public.quotes;
drop function if exists public.fn_quotes_max_validity();

-- 4) aviso de margem ----------------------------------------------------------
drop function if exists public.quote_margin_alert(uuid);

-- 5) desconto padrao propagado ------------------------------------------------
drop trigger if exists trg_propagate_default_discount on public.quote_commercial_rules;
drop function if exists public.fn_propagate_default_discount();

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

-- 6) a tabela de parametros ---------------------------------------------------
drop trigger if exists trg_audit_quote_commercial_rules on public.quote_commercial_rules;
drop trigger if exists trg_quote_commercial_rules_stamp on public.quote_commercial_rules;
drop table if exists public.quote_commercial_rules;

-- 7) a foto de antes cumpriu o papel: sai junto (nada de negocio mora nela)
drop table if exists public.seller_discount_limits_antes_20270103100000;
drop function if exists public.fn_quote_commercial_rules_stamp();

commit;
