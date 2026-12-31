-- Regras comerciais do orcamento (decisoes do dono de 14 e 15/12/2026)
--
-- Rollback: supabase/rollbacks/20270103100000_rollback.sql
--
-- 1. Validade da proposta: 7 dias corridos. O vendedor pode reduzir, nunca aumentar.
-- 2. Pedido minimo: parametro em tela, valor inicial R$ 3.500. O dono ainda nao disse o que
--    acontece abaixo dele; por isso o modo nasce em 'avisar' (nada trava) e pode virar 'bloquear'.
-- 3. Desconto que o vendedor da sozinho: padrao geral de 10%, com excecao por vendedor.
--    Acima dele, o Coordenador Comercial aprova sem teto (sai o bloqueio "nem com aprovacao").
-- 4. Aviso de margem: ao aprovar, a gestao ve se a venda fica abaixo de 2x o custo. So aviso.
--
-- Reaplicavel. Nao apaga linha nenhuma.

-- ---------------------------------------------------------------------------
-- Parametros (uma linha so)
-- ---------------------------------------------------------------------------
create table if not exists public.quote_commercial_rules ( -- soft-delete-exempt: tabela de parametro com uma unica linha (`uma_linha_so`); nao ha exclusao de registro, so UPDATE do valor vigente — que por isso fica registrado em quote_commercial_rules_historico.
  id                      uuid primary key default gen_random_uuid(),
  singleton               boolean not null default true unique check (singleton),
  default_discount_percent numeric not null default 10
    check (default_discount_percent >= 0 and default_discount_percent <= 100),
  min_order_value         numeric not null default 3500 check (min_order_value >= 0),
  min_order_mode          text not null default 'avisar' check (min_order_mode in ('avisar', 'bloquear')),
  updated_by              uuid references public.profiles(user_id) on delete set null,
  updated_at              timestamptz not null default now()
);

comment on table public.quote_commercial_rules is
  'Parametros comerciais do orcamento (linha unica). Editado pelo Coordenador Comercial e administradores.';
comment on column public.quote_commercial_rules.default_discount_percent is
  'Desconto que o vendedor da sozinho quando nao tem excecao propria em seller_discount_limits.';
comment on column public.quote_commercial_rules.min_order_mode is
  'avisar = so mostra o aviso; bloquear = abaixo do minimo so a gestao comercial envia ao cliente.';

insert into public.quote_commercial_rules (singleton) values (true)
on conflict (singleton) do nothing;

alter table public.quote_commercial_rules enable row level security;
revoke all on public.quote_commercial_rules from public, anon, authenticated;
grant select on public.quote_commercial_rules to authenticated;
grant update (default_discount_percent, min_order_value, min_order_mode)
  on public.quote_commercial_rules to authenticated;
grant all on public.quote_commercial_rules to service_role;

drop policy if exists quote_commercial_rules_select on public.quote_commercial_rules;
create policy quote_commercial_rules_select on public.quote_commercial_rules
  for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists quote_commercial_rules_update on public.quote_commercial_rules;
create policy quote_commercial_rules_update on public.quote_commercial_rules
  for update to authenticated
  using (public.is_coord_or_above((select auth.uid())))
  with check (public.is_coord_or_above((select auth.uid())));

create or replace function public.fn_quote_commercial_rules_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.fn_quote_commercial_rules_stamp() from public, anon, authenticated;

drop trigger if exists trg_quote_commercial_rules_stamp on public.quote_commercial_rules;
create trigger trg_quote_commercial_rules_stamp
  before update on public.quote_commercial_rules
  for each row execute function public.fn_quote_commercial_rules_stamp();

-- quem mudou, quando e de quanto para quanto
drop trigger if exists trg_audit_quote_commercial_rules on public.quote_commercial_rules;
create trigger trg_audit_quote_commercial_rules
  after insert or update or delete on public.quote_commercial_rules
  for each row execute function public.fn_audit_row_change();

-- ---------------------------------------------------------------------------
-- Desconto: padrao geral + excecao por vendedor
-- ---------------------------------------------------------------------------
-- max_discount_percent continua sendo o valor EFETIVO (as funcoes de desconto nao mudam);
-- uses_default diz se ele acompanha o padrao geral.
alter table public.seller_discount_limits
  add column if not exists uses_default boolean not null default false;
comment on column public.seller_discount_limits.uses_default is
  'true = segue quote_commercial_rules.default_discount_percent; false = excecao deste vendedor.';

create or replace function public.fn_seller_discount_limit_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_padrao numeric;
begin
  if not new.uses_default then
    return new;
  end if;
  select r.default_discount_percent into v_padrao from public.quote_commercial_rules r;
  -- valor proprio gravado sem mexer em uses_default (tela antiga) = excecao
  if tg_op = 'UPDATE' and old.uses_default
     and new.max_discount_percent is distinct from old.max_discount_percent
     and new.max_discount_percent is distinct from v_padrao then
    new.uses_default := false;
    return new;
  end if;
  new.max_discount_percent := coalesce(v_padrao, new.max_discount_percent);
  return new;
end;
$$;
revoke all on function public.fn_seller_discount_limit_default() from public, anon, authenticated;

drop trigger if exists trg_seller_discount_limit_default on public.seller_discount_limits;
create trigger trg_seller_discount_limit_default
  before insert or update on public.seller_discount_limits
  for each row execute function public.fn_seller_discount_limit_default();

create or replace function public.fn_propagate_default_discount()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.seller_discount_limits
     set max_discount_percent = new.default_discount_percent
   where uses_default
     and max_discount_percent is distinct from new.default_discount_percent;
  return null;
end;
$$;
revoke all on function public.fn_propagate_default_discount() from public, anon, authenticated;

drop trigger if exists trg_propagate_default_discount on public.quote_commercial_rules;
create trigger trg_propagate_default_discount
  after update of default_discount_percent on public.quote_commercial_rules
  for each row when (old.default_discount_percent is distinct from new.default_discount_percent)
  execute function public.fn_propagate_default_discount();

-- vendedor novo nasce no padrao geral (antes nascia com 0%)
create or replace function public.fn_ensure_seller_discount_limit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.role = 'vendedor'::public.app_role then
    insert into public.seller_discount_limits (user_id, max_discount_percent, uses_default, set_by, notes)
    values (
      new.user_id,
      0,
      true,
      coalesce(new.granted_by, new.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2). Segue o padrao geral.'
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Desfazer verdadeiro: o valor anterior das linhas que mudam fica guardado
-- antes do UPDATE, para o rollback restaurar exatamente o que existia.
--
-- Sem isto o desfazer "voltava" o schema mas deixava os dados no valor novo:
-- os 72 vendedores em 0% automatico ficavam em 10% (uses_default = true) e o
-- approval_required_above = 10 nao retornava (ficava nulo). Nada e apagado;
-- a tabela de apoio e preenchida com a foto do que havia antes da mudanca.
-- ---------------------------------------------------------------------------
-- Só quando a tabela ja existe (o desfazer pode ter removido; ela volta no
-- bloco 7 da migration). O desconto de quem nao segue padrao e uma excecao.
do $$
begin
  if to_regclass('public.quote_commercial_rules') is not null then
    insert into public.quote_commercial_rules (singleton) values (true)
    on conflict do nothing;
  end if;
end $$;

alter table public.seller_discount_limits
  add column if not exists uses_default boolean not null default false;

create table if not exists public.seller_discount_limits_antes_20270103100000 (
  user_id                     uuid primary key,
  max_discount_percent        numeric,
  uses_default_antes          boolean,
  approval_required_above_antes numeric,
  padrao_gravado              numeric,
  alterado_em                 timestamptz not null default now()
);
comment on table public.seller_discount_limits_antes_20270103100000 is
  'E223 (31/12/2026): foto de seller_discount_limits ANTES de 20270103100000 mudar os dados. So o rollback le. Nenhuma linha e apagada.';

-- so o servidor enxerga: e tabela de apoio do desfazer, nao de tela
revoke all on table public.seller_discount_limits_antes_20270103100000 from public, anon, authenticated;
alter table public.seller_discount_limits_antes_20270103100000 enable row level security;

-- Quem nunca teve valor definido por uma pessoa (0% automatico) passa ao padrao geral.
-- Valor escolhido por alguem (5%, 10%, 100%) fica como excecao.
do $$
declare
  v_padrao numeric := 0;
begin
  -- tabela de parametros pode ter saido no desfazer anterior: sem ela, padrao 0
  if to_regclass('public.quote_commercial_rules') is not null then
    select r.default_discount_percent into v_padrao
      from public.quote_commercial_rules r limit 1;
    v_padrao := coalesce(v_padrao, 0);
  end if;

  insert into public.seller_discount_limits_antes_20270103100000
    (user_id, max_discount_percent, uses_default_antes, approval_required_above_antes, padrao_gravado)
  select l.user_id, l.max_discount_percent, l.uses_default, l.approval_required_above, v_padrao
    from public.seller_discount_limits l
   where not l.uses_default
     and l.max_discount_percent = 0
     and l.notes like 'Limite criado automaticamente quando user virou vendedor (A1-2)%'
  on conflict (user_id) do nothing;
end $$;

update public.seller_discount_limits
   set uses_default = true
 where not uses_default
   and max_discount_percent = 0
   and notes like 'Limite criado automaticamente quando user virou vendedor (A1-2)%';

-- O 10 gravado por padrao em approval_required_above virava "bloqueado mesmo com aprovacao"
-- na tela. A decisao do dono e aprovacao sem teto: o campo volta a ser opcional.
alter table public.seller_discount_limits alter column approval_required_above drop default;

-- mesma foto acima ja guardou este campo; guarda agora quem so cai nesta segunda regra
do $$
declare
  v_padrao numeric := 0;
begin
  if to_regclass('public.quote_commercial_rules') is not null then
    select r.default_discount_percent into v_padrao
      from public.quote_commercial_rules r limit 1;
    v_padrao := coalesce(v_padrao, 0);
  end if;

  insert into public.seller_discount_limits_antes_20270103100000
    (user_id, max_discount_percent, uses_default_antes, approval_required_above_antes, padrao_gravado)
  select l.user_id, l.max_discount_percent, l.uses_default, l.approval_required_above, v_padrao
    from public.seller_discount_limits l
   where l.approval_required_above = 10
  on conflict (user_id) do nothing;
end $$;

update public.seller_discount_limits
   set approval_required_above = null
 where approval_required_above = 10;

-- ---------------------------------------------------------------------------
-- Validade da proposta: no maximo 7 dias corridos
-- ---------------------------------------------------------------------------
create or replace function public.fn_quotes_max_validity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  c_dias    constant integer := 7;
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_teto    date := (now() at time zone 'America/Sao_Paulo')::date + c_dias;
  v_mudou   boolean := true;
  v_entrou  boolean := true;
begin
  if tg_op = 'UPDATE' then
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
      c_dias, to_char(v_teto, 'DD/MM/YYYY')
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

drop trigger if exists trg_quotes_max_validity on public.quotes;
create trigger trg_quotes_max_validity
  before insert or update of valid_until, status on public.quotes
  for each row execute function public.fn_quotes_max_validity();

-- ---------------------------------------------------------------------------
-- Pedido minimo: conferido no fim da transacao que envia o orcamento
-- ---------------------------------------------------------------------------
create or replace function public.fn_quotes_min_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_regra  public.quote_commercial_rules%rowtype;
  v_quote  public.quotes%rowtype;
  v_valor  numeric;
begin
  if auth.uid() is null then return null; end if;

  select * into v_regra from public.quote_commercial_rules;
  if not found or v_regra.min_order_mode <> 'bloquear' then return null; end if;

  -- le a linha final: os itens podem ter mudado depois do evento que disparou o gatilho
  select * into v_quote from public.quotes where id = new.id;
  if not found or v_quote.status <> 'sent' then return null; end if;

  -- mercadoria com desconto, sem frete (mesma conta de fn_quotes_calc_real_values)
  v_valor := coalesce(v_quote.subtotal, 0) - case
    when coalesce(v_quote.discount_percent, 0) > 0
      then round(coalesce(v_quote.subtotal, 0) * v_quote.discount_percent / 100.0, 2)
    else coalesce(v_quote.discount_amount, 0) end;

  if v_valor < v_regra.min_order_value and not public.is_coord_or_above(auth.uid()) then
    raise exception 'Pedido de R$ % abaixo do mínimo de R$ %. Fale com o Coordenador Comercial para liberar.',
      to_char(v_valor, 'FM999999990.00'), to_char(v_regra.min_order_value, 'FM999999990.00')
      using errcode = '23514', hint = 'pedido_minimo';
  end if;
  return null;
end;
$$;
revoke all on function public.fn_quotes_min_order() from public, anon, authenticated;

drop trigger if exists trg_quotes_min_order_insert on public.quotes;
create constraint trigger trg_quotes_min_order_insert
  after insert on public.quotes
  deferrable initially deferred
  for each row when (new.status = 'sent')
  execute function public.fn_quotes_min_order();

drop trigger if exists trg_quotes_min_order_update on public.quotes;
create constraint trigger trg_quotes_min_order_update
  after update on public.quotes
  deferrable initially deferred
  for each row when (
    new.status = 'sent' and (
      old.status is distinct from new.status
      or old.subtotal is distinct from new.subtotal
      or old.discount_percent is distinct from new.discount_percent
      or old.discount_amount is distinct from new.discount_amount
    )
  )
  execute function public.fn_quotes_min_order();

-- ---------------------------------------------------------------------------
-- Aviso de margem para quem aprova o desconto
-- ---------------------------------------------------------------------------
-- Devolve so o resultado da conta. Preco de custo por item nao sai daqui.
-- Compara mercadoria com mercadoria: a gravacao fica fora porque o banco nao guarda o custo dela.
create or replace function public.quote_margin_alert(p_quote_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quote     public.quotes%rowtype;
  v_venda     numeric;
  v_custo     numeric;
  v_itens     integer;
  v_sem_custo integer;
begin
  if auth.uid() is null or not public.is_coord_or_above(auth.uid()) then
    raise exception 'Apenas a gestão comercial vê a margem.' using errcode = '42501';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id;
  if not found or not public.user_is_org_member(v_quote.organization_id) then
    raise exception 'orcamento_nao_encontrado' using errcode = '42501';
  end if;

  select count(*),
         count(*) filter (where coalesce(p.cost_price, 0) <= 0),
         sum(qi.quantity * qi.unit_price) filter (where p.cost_price > 0),
         sum(qi.quantity * p.cost_price)  filter (where p.cost_price > 0)
    into v_itens, v_sem_custo, v_venda, v_custo
    from public.quote_items qi
    left join public.products p on p.id = qi.product_id
   where qi.quote_id = p_quote_id;

  -- o desconto real (ja sem a margem de negociacao) incide sobre o preco de tabela do item
  v_venda := round(v_venda * (1 - coalesce(v_quote.real_discount_percent, 0) / 100.0), 2);

  return jsonb_build_object(
    'custo_disponivel', coalesce(v_custo, 0) > 0,
    'itens', v_itens,
    'itens_sem_custo', v_sem_custo,
    'multiplo_do_custo', case when v_custo > 0 then round(v_venda / v_custo, 2) end,
    'margem_percentual', case when v_custo > 0 and v_venda > 0
                              then round((v_venda - v_custo) / v_venda * 100, 1) end,
    'abaixo_de_2x', coalesce(v_custo > 0 and v_venda < 2 * v_custo, false)
  );
end;
$$;
revoke all on function public.quote_margin_alert(uuid) from public, anon, authenticated;
grant execute on function public.quote_margin_alert(uuid) to authenticated, service_role;
comment on function public.quote_margin_alert(uuid) is
  'Aviso de margem (venda abaixo de 2x o custo) para quem aprova desconto. So gestao comercial; nunca trava.';
