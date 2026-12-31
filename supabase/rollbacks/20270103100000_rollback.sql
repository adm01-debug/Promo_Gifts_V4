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

  -- max_discount_percent/uses_default: volta ao valor de antes quem AINDA tem o
  -- valor que a migration pos. Comparar so o `uses_default` nao serve: toda linha
  -- ativa o gatilho, e uma pessoa que mandou reaplicar o padrao deixaria o flag
  -- em true com outro valor. Valor ja diferente do pos-migration = alguem mexeu
  -- de proposito; fica como esta.
  update public.seller_discount_limits l
     set max_discount_percent = a.max_discount_percent,
         uses_default = a.uses_default_antes
    from public.seller_discount_limits_antes_20270103100000 a
   where a.user_id = l.user_id
     and a.uses_default_antes = false
     and l.uses_default = true
     and l.max_discount_percent is not distinct from a.padrao_gravado;

  -- Quem foi mexido por pessoa depois da migration (d=7) tem o valor dela
  -- preservado, mas o flag nao pode ficar em true: com true, o gatilho volta a
  -- gravar o padrao no proximo ajuste. Excecao propria = uses_default false.
  update public.seller_discount_limits l
     set uses_default = false
    from public.seller_discount_limits_antes_20270103100000 a
   where a.user_id = l.user_id
     and a.uses_default_antes = false
     and l.uses_default = true
     and l.max_discount_percent is distinct from a.padrao_gravado;
  get diagnostics v_voltou = row_count;
  raise notice 'E223: % limite(s) de desconto voltaram ao valor de antes', v_voltou;

  -- approval_required_above: volta o valor de antes de quem continua com o que a
  -- migration pos. Sem a tabela de parametros, a foto guarda padrao_gravado = 0
  -- (nao 10); por isso o caso "ainda nulo" e checado primeiro. Teto definido por
  -- pessoa depois da migration (20) fica como ela deixou.
  update public.seller_discount_limits l
     set approval_required_above = a.approval_required_above_antes
    from public.seller_discount_limits_antes_20270103100000 a
   where a.user_id = l.user_id
     and a.approval_required_above_antes is not null
     and (l.approval_required_above is null
          or l.approval_required_above is not distinct from a.approval_required_above_antes);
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

-- fn_ensure_seller_discount_limit volta exatamente como esta na producao
-- (corpo lido por pg_get_functiondef, nao escrito de memoria)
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

alter table public.seller_discount_limits
  drop column if exists uses_default;

alter table public.seller_discount_limits
  alter column approval_required_above set default 10;

-- 6) a tabela de parametros so sai se ninguem a ajustou de verdade.
-- Se o Coordenador ja mudou desconto padrao/pedido minimo (updated_by preenchido),
-- a tabela fica e o desfazer avisa: apagar ali destruiria decisao de negocio.
do $$
declare
  v_mexida boolean := false;
begin
  if to_regclass('public.quote_commercial_rules') is null then
    raise notice 'E223: quote_commercial_rules nao existe; nada a decidir';
    return;
  end if;

  select exists (
    select 1 from public.quote_commercial_rules
     where updated_by is not null
        or (default_discount_percent is distinct from 10)
        or (min_order_value is distinct from 3500)
  ) into v_mexida;

  if v_mexida then
    raise notice 'E223: quote_commercial_rules foi ajustada (updated_by/valores nao sao os iniciais) - tabela MANTIDA. Revise a mao antes de remover.';
  else
    drop trigger if exists trg_audit_quote_commercial_rules on public.quote_commercial_rules;
    drop trigger if exists trg_quote_commercial_rules_stamp on public.quote_commercial_rules;
    drop table public.quote_commercial_rules;
    drop function if exists public.fn_quote_commercial_rules_stamp();
    raise notice 'E223: quote_commercial_rules estava intacta e foi removida';
  end if;
end $$;

-- 7) a foto de antes cumpriu o papel: sai junto (nada de negocio mora nela)
drop table if exists public.seller_discount_limits_antes_20270103100000;
drop function if exists public.fn_quote_commercial_rules_stamp();

commit;
