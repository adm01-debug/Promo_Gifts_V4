-- E267: a validade da proposta vira parametro editavel e o Coordenador Comercial altera as regras.
--
-- Depende de 20270103100000 (tabela) e 20270105140000 (funcao de validade vigente).
--
-- 1. quote_commercial_rules.validity_days: 1 a 90, nasce em 7.
-- 2. fn_quotes_max_validity: o teto passa a ser lido da regra, no lugar do 7 fixo. O resto da
--    funcao e o de 20270105140000. Vira SECURITY DEFINER para a leitura da regra nao depender
--    de quem grava o orcamento.
-- 3. A alteracao das regras passa a aceitar tambem o papel `coordenador`.
--
-- Reaplicavel. Nao apaga linha nenhuma.
-- Aplicar pelo workflow db-apply-migration.yml.
--
-- Rollback: supabase/rollbacks/20270106100000_rollback.sql

do $guarda$
begin
  if to_regclass('public.quote_commercial_rules') is null
     or to_regprocedure('public.fn_quotes_max_validity()') is null then
    raise exception '20270106100000: aplique antes as mudanças 20270103100000 a 20270105140000.';
  end if;
end
$guarda$;

alter table public.quote_commercial_rules
  add column if not exists validity_days integer not null default 7;
alter table public.quote_commercial_rules
  drop constraint if exists quote_commercial_rules_validity_days_check;
alter table public.quote_commercial_rules
  add constraint quote_commercial_rules_validity_days_check check (validity_days between 1 and 90);
comment on column public.quote_commercial_rules.validity_days is
  'Validade da proposta em dias corridos: prazo padrao e maximo. O vendedor reduz, nunca aumenta.';

grant update (validity_days) on public.quote_commercial_rules to authenticated;

drop policy if exists quote_commercial_rules_update on public.quote_commercial_rules;
create policy quote_commercial_rules_update on public.quote_commercial_rules
  for update to authenticated
  using (
    public.is_coord_or_above((select auth.uid()))
    or public.has_role((select auth.uid()), 'coordenador'::public.app_role)
  )
  with check (
    public.is_coord_or_above((select auth.uid()))
    or public.has_role((select auth.uid()), 'coordenador'::public.app_role)
  );

create or replace function public.fn_quotes_max_validity()
returns trigger
language plpgsql
security definer
set search_path = '', pg_temp
as $$
declare
  v_dias    integer;
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto    date;
  v_mudou   boolean := true;
  v_entrou  boolean := true;
begin
  select r.validity_days into v_dias from public.quote_commercial_rules r;
  v_dias := coalesce(v_dias, 7);
  v_teto := v_hoje + v_dias;

  if tg_op = 'UPDATE' then
    -- limpar a data de proposta enviada e vigente mantem a validade ja enviada
    if new.valid_until is null and old.sent_at is not null and old.valid_until >= v_hoje then
      new.valid_until := old.valid_until;
    end if;
    v_mudou  := new.valid_until is distinct from old.valid_until;
    v_entrou := new.status is distinct from old.status;
  end if;

  -- proposta que sai do rascunho sem data vale o prazo padrao
  if new.valid_until is null and new.status in ('pending', 'pending_approval', 'sent') then
    new.valid_until := v_teto;
    return new;
  end if;

  if new.valid_until is null
     or not (v_mudou or (v_entrou and new.status in ('pending', 'pending_approval', 'sent'))) then
    return new;
  end if;

  if new.valid_until > v_teto then
    raise exception 'A validade da proposta é de no máximo % dias (até %). O vendedor pode reduzir, nunca aumentar.',
      v_dias, to_char(v_teto, 'DD/MM/YYYY')
      using errcode = '23514', hint = 'validade_maxima';
  end if;

  -- ja enviada e ainda valendo: so reduz. Vencida, reemite com prazo novo.
  if tg_op = 'UPDATE' and v_mudou
     and old.sent_at is not null
     and old.valid_until >= v_hoje
     and new.valid_until > old.valid_until then
    raise exception 'Esta proposta já foi enviada com validade até %. A validade pode ser reduzida, nunca aumentada.',
      to_char(old.valid_until, 'DD/MM/YYYY')
      using errcode = '23514', hint = 'validade_so_reduz';
  end if;

  return new;
end;
$$;
revoke all on function public.fn_quotes_max_validity() from public, anon, authenticated;
