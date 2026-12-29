-- Gravacao do fornecedor (regras de quem grava o que, por qual preco e com que prazo)
--
-- Rollback: supabase/rollbacks/20270104010000_rollback.sql
--
-- A tela e a lib ja existem (src/lib/engraving-supply, src/lib/engraving-supply/../components/engraving)
-- e leem estas tres tabelas e a funcao fn_gravacao_do_item. Sem elas a tela nao abre.
--
-- Decisao de negocio que esta migration materializa:
--   * A regra vale por especificidade: produto+tecnica > produto > grupo+tecnica > grupo >
--     fornecedor+tecnica > fornecedor. A primeira que estiver em vigor responde.
--   * `mode = 'custo'`: a gravacao do fornecedor entra como custo e o item continua precificado
--     pela tabela de precos da Promo.
--   * `mode = 'inclusa'`: o preco do fornecedor JA inclui a gravacao. Ai o acrescimo de venda
--     (sale_unit_extra) e obrigatorio, senao o item sai com preco errado.
--   * A funcao calcula o acrescimo a partir da tabela oficial de gravacao
--     (tabela_preco_gravacao_oficial: custo_aplicacao + setup por cor) aplicando o markup.
--   * A funcao devolve `bloqueio` quando o fornecedor nao grava o que o item pede: cores acima do
--     maximo, tamanho acima da area, quantidade abaixo do minimo, tecnica diferente.
--   * A funcao NUNCA devolve o custo (só o acrescimo de venda), porque quem le a tela e o vendedor.
--
-- Reaplicavel. Nao apaga linha nenhuma.

-- ---------------------------------------------------------------------------
-- Parametros (uma linha so)
-- ---------------------------------------------------------------------------
create table if not exists public.engraving_supply_settings ( -- soft-delete-exempt: tabela de parametro com uma unica linha (`singleton`); so UPDATE do valor vigente, nunca exclusao.
  id                 uuid primary key default gen_random_uuid(),
  singleton          boolean not null default true unique check (singleton),
  enabled            boolean not null default false,
  extra_multiplier   numeric(6,3) check (extra_multiplier is null or extra_multiplier >= 0),
  updated_by         uuid references public.profiles(user_id) on delete set null,
  updated_at         timestamptz not null default now()
);

comment on table public.engraving_supply_settings is
  'Chave geral da gravacao feita pelo fornecedor (linha unica). Desligada = o sistema usa so a gravacao da Promo.';
comment on column public.engraving_supply_settings.extra_multiplier is
  'Multiplicador aplicado sobre o acrescimo calculado pela tabela oficial. Null = usa o markup da propria tabela.';

insert into public.engraving_supply_settings (singleton) values (true)
on conflict (singleton) do nothing;

-- ---------------------------------------------------------------------------
-- Regras: quem grava o que
-- ---------------------------------------------------------------------------
create table if not exists public.engraving_supply_rules ( -- soft-delete-exempt: a regra nao exclui, so desliga (`is_active = false`) porque o historico e o item do orcamento apontam para ela.
  id                   uuid primary key default gen_random_uuid(),
  supplier_id          uuid not null references public.suppliers(id) on delete cascade,
  product_id           uuid references public.products(id) on delete cascade,
  product_group_id     uuid references public.product_groups(id) on delete cascade,
  technique_group      text,
  mode                 text not null check (mode in ('custo', 'inclusa')),
  included_text        text,
  price_source         text check (price_source is null or price_source in ('fornecedor', 'percentual', 'sem_acrescimo')),
  price_percent        numeric(6,2) check (price_percent is null or (price_percent >= 0 and price_percent <= 1000)),
  min_quantity         integer check (min_quantity is null or min_quantity >= 1),
  max_engravings       integer not null default 1 check (max_engravings >= 1),
  supplier_lead_days   integer check (supplier_lead_days is null or supplier_lead_days >= 0),
  max_colors           integer check (max_colors is null or max_colors >= 1),
  max_width_cm         numeric(8,2) check (max_width_cm is null or max_width_cm > 0),
  max_height_cm        numeric(8,2) check (max_height_cm is null or max_height_cm > 0),
  valid_from           date,
  valid_until          date,
  is_active            boolean not null default true,
  note                 text,
  created_by           uuid references public.profiles(user_id) on delete set null,
  updated_by           uuid references public.profiles(user_id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint engraving_supply_rules_periodo
    check (valid_until is null or valid_from is null or valid_until >= valid_from),
  -- Sem grupo a regra e do produto; com grupo ela vale para o grupo inteiro.
  constraint engraving_supply_rules_alvo
    check (product_id is not null or product_group_id is not null)
);

comment on table public.engraving_supply_rules is
  'O que cada fornecedor grava, por produto ou grupo de produtos e por tecnica. Uma regra por alvo.';
comment on column public.engraving_supply_rules.mode is
  'custo = a gravacao entra como custo e o item e precificado pela tabela da Promo; inclusa = o preco do fornecedor ja traz a gravacao.';
comment on column public.engraving_supply_rules.technique_group is
  'Grupo de tecnica (tabela_preco_gravacao_oficial.grupo_tecnica). Null = a regra nao restringe tecnica.';
comment on column public.engraving_supply_rules.price_source is
  'Como sai o acrescimo de venda: fornecedor = valor informado por ele; percentual = price_percent sobre o produto; sem_acrescimo = nada.';

-- Uma regra ativa por alvo (fornecedor + produto/grupo + tecnica). Regras desligadas podem repetir.
create unique index if not exists engraving_supply_rules_alvo_unico
  on public.engraving_supply_rules (
    supplier_id,
    coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(product_group_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(lower(technique_group), '')
  )
  where is_active;

create index if not exists engraving_supply_rules_lookup
  on public.engraving_supply_rules (supplier_id, is_active);

-- ---------------------------------------------------------------------------
-- Historico: quem mudou, quando, de que para que
-- ---------------------------------------------------------------------------
create table if not exists public.engraving_supply_rules_history ( -- soft-delete-exempt: trilha de auditoria imutavel; nao ha update nem delete do registro.
  id           bigserial primary key,
  rule_id      uuid not null references public.engraving_supply_rules(id) on delete cascade,
  changed_at   timestamptz not null default now(),
  changed_by   uuid,
  old_data     jsonb,
  new_data     jsonb
);

comment on table public.engraving_supply_rules_history is
  'Trilha das alteracoes das regras de gravacao do fornecedor (before/after).';

create index if not exists engraving_supply_rules_history_rule
  on public.engraving_supply_rules_history (rule_id, changed_at desc);

-- ---------------------------------------------------------------------------
-- Colunas da gravacao no item do orcamento e na personalizacao
-- ---------------------------------------------------------------------------
alter table public.quote_items
  add column if not exists engraving_source          text
    check (engraving_source is null or engraving_source in ('fornecedor', 'promo')),
  add column if not exists engraving_technique_group text,
  add column if not exists engraving_reason          text
    check (engraving_reason is null or engraving_reason in ('outro', 'prazo', 'tecnica')),
  add column if not exists engraving_reason_text     text,
  add column if not exists engraving_rule_id         uuid references public.engraving_supply_rules(id) on delete set null,
  add column if not exists engraving_sale_unit_extra numeric(12,4)
    check (engraving_sale_unit_extra is null or engraving_sale_unit_extra >= 0),
  add column if not exists engraving_included_text   text,
  add column if not exists engraving_terms           jsonb;

comment on column public.quote_items.engraving_source is
  'fornecedor = a gravacao e feita pelo fornecedor; promo = feita pela Promo. Null = item antigo, nunca passou pela regra.';
comment on column public.quote_items.engraving_sale_unit_extra is
  'Acrescimo de venda por peca calculado na hora de salvar. Congelado no item para o preco nao mudar depois.';
comment on column public.quote_items.engraving_terms is
  'O que o fornecedor grava neste item (tecnicas, cores, tamanho, prazo), como veio na regra.';

alter table public.quote_item_personalizations
  add column if not exists supplier_engraved boolean not null default false;

comment on column public.quote_item_personalizations.supplier_engraved is
  'true = esta area de gravacao e executada pelo fornecedor, nao pela Promo.';

-- ---------------------------------------------------------------------------
-- Carimbos de autoria e historico
-- ---------------------------------------------------------------------------
create or replace function public.fn_engraving_supply_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  end if;
  return new;
end;
$$;
revoke all on function public.fn_engraving_supply_stamp() from public, anon, authenticated;

drop trigger if exists trg_engraving_supply_rules_stamp on public.engraving_supply_rules;
create trigger trg_engraving_supply_rules_stamp
  before insert or update on public.engraving_supply_rules
  for each row execute function public.fn_engraving_supply_stamp();

create or replace function public.fn_engraving_supply_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.engraving_supply_rules_history (rule_id, changed_by, old_data, new_data)
  values (
    coalesce(new.id, old.id),
    auth.uid(),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;
revoke all on function public.fn_engraving_supply_history() from public, anon, authenticated;

drop trigger if exists trg_engraving_supply_rules_history on public.engraving_supply_rules;
create trigger trg_engraving_supply_rules_history
  after insert or update on public.engraving_supply_rules
  for each row execute function public.fn_engraving_supply_history();

-- ---------------------------------------------------------------------------
-- fn_gravacao_do_item: responde o que vale para o item
-- ---------------------------------------------------------------------------
drop function if exists public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric);

create or replace function public.fn_gravacao_do_item(
  p_product_id      uuid,
  p_variant_id      uuid default null,
  p_technique_group text default null,
  p_quantity        integer default 1,
  p_colors          integer default null,
  p_width_cm        numeric default null,
  p_height_cm       numeric default null
)
returns table (
  mode              text,
  included_text     text,
  technique_groups  text[],
  supplier_lead_days integer,
  min_quantity      integer,
  max_engravings    integer,
  max_colors        integer,
  max_width_cm      numeric,
  max_height_cm     numeric,
  sale_unit_extra   numeric,
  rule_id           uuid,
  origem            text,
  bloqueio          text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_chave    boolean;
  v_regra    public.engraving_supply_rules%rowtype;
  v_prior    integer;
  v_origem   text;
  v_tabela   public.tabela_preco_gravacao_oficial%rowtype;
  v_grupo    uuid;
  v_extra    numeric;
  v_mult     numeric;
  v_bloqueio text;
begin
  select s.enabled, s.extra_multiplier into v_chave, v_mult
    from public.engraving_supply_settings s where s.singleton;
  v_chave := coalesce(v_chave, false);

  -- Produto inexistente devolve "sem regra": a tela nao quebra.
  if p_product_id is null then
    return query select 'custo'::text, null::text, '{}'::text[], null::integer, null::integer,
      1, null::integer, null::numeric, null::numeric, null::numeric, null::uuid, 'padrao'::text, null::text;
    return;
  end if;

  -- Grupo do produto: so para a regra "grupo" (null quando o produto nao tem grupo).
  select pp.group_id into v_grupo from public.products pp where pp.id = p_product_id;

  -- A regra mais especifica que estiver em vigor para o fornecedor deste produto.
  select lvl.id, lvl.supplier_id, lvl.product_id, lvl.product_group_id, lvl.technique_group,
         lvl.mode, lvl.included_text, lvl.price_source, lvl.price_percent,
         lvl.min_quantity, lvl.max_engravings, lvl.supplier_lead_days, lvl.max_colors,
         lvl.max_width_cm, lvl.max_height_cm, lvl.valid_from, lvl.valid_until,
         lvl.is_active, lvl.note, lvl.created_by, lvl.updated_by, lvl.created_at, lvl.updated_at
    into v_regra
    from (
      select rr.*,
        case
          when rr.product_id is not null and rr.technique_group is not null then 1
          when rr.product_id is not null then 2
          when rr.product_group_id is not null and rr.technique_group is not null then 3
          when rr.product_group_id is not null then 4
          when rr.technique_group is not null then 5
          else 6
        end as prioridade,
        case
          when rr.product_id is not null and rr.technique_group is not null then 'produto_tecnica'
          when rr.product_id is not null then 'produto'
          when rr.product_group_id is not null and rr.technique_group is not null then 'grupo_tecnica'
          when rr.product_group_id is not null then 'grupo'
          when rr.technique_group is not null then 'fornecedor_tecnica'
          else 'fornecedor'
        end as origem
        from public.engraving_supply_rules rr
        join public.products pp on pp.id = p_product_id
       where rr.is_active
         and rr.supplier_id = pp.supplier_id
         and (rr.valid_from is null or rr.valid_from <= current_date)
         and (rr.valid_until is null or rr.valid_until >= current_date)
         and (rr.product_id is null or rr.product_id = p_product_id)
         and (rr.product_group_id is null or rr.product_group_id = pp.group_id)
         and (rr.technique_group is null
              or p_technique_group is null
              or lower(rr.technique_group) = lower(p_technique_group))
    ) lvl
    order by lvl.prioridade, lvl.updated_at desc
    limit 1;

  select lvl.origem into v_origem from (
      select rr.id,
        case
          when rr.product_id is not null and rr.technique_group is not null then 'produto_tecnica'
          when rr.product_id is not null then 'produto'
          when rr.product_group_id is not null and rr.technique_group is not null then 'grupo_tecnica'
          when rr.product_group_id is not null then 'grupo'
          when rr.technique_group is not null then 'fornecedor_tecnica'
          else 'fornecedor'
        end as origem
        from public.engraving_supply_rules rr where rr.id = v_regra.id
    ) lvl;

  if not found then
    -- Sem regra: a gravacao da Promo assume (comportamento de antes desta funcionalidade).
    return query select 'custo'::text, null::text, '{}'::text[], null::integer, null::integer,
      1, null::integer, null::numeric, null::numeric, null::numeric, null::uuid, 'padrao'::text, null::text;
    return;
  end if;

  -- Chave desligada: a regra existe mas nao vale.
  if not v_chave then
    return query select 'custo'::text, null::text, '{}'::text[], null::integer, null::integer,
      1, null::integer, null::numeric, null::numeric, null::numeric, null::uuid, 'padrao'::text, null::text;
    return;
  end if;

  -- Acrescimo de venda pela tabela oficial de gravacao.
  v_extra := null;
  if v_regra.mode = 'inclusa' then
    if v_regra.price_source = 'sem_acrescimo' then
      v_extra := 0;
    elsif v_regra.price_source = 'percentual' then
      v_extra := round(coalesce((
        select p.sale_price from public.products p where p.id = p_product_id
      ), 0) * coalesce(v_regra.price_percent, 0) / 100.0, 4);
    else
      select t.* into v_tabela
        from public.tabela_preco_gravacao_oficial t
       where t.ativo
         and (p_technique_group is null or lower(t.grupo_tecnica) = lower(p_technique_group))
       order by t.ordem_exibicao
       limit 1;
      if found then
        -- custo por peca na tabela oficial: aplicacao + manuseio (setup e custo unico, nao entra
        -- no acrescimo por peca). O multiplicador/`markup` e aplicado logo abaixo.
        v_extra := coalesce(v_tabela.custo_aplicacao, 0) + coalesce(v_tabela.custo_manuseio, 0);
        v_extra := round(v_extra * (1 + coalesce(v_mult, coalesce(v_tabela.markup_percent, 0)) / 100.0), 4);
      end if;
    end if;
  end if;

  -- O que impede o fornecedor de executar.
  v_bloqueio := null;
  if v_regra.max_colors is not null and p_colors is not null and p_colors > v_regra.max_colors then
    v_bloqueio := 'cores';
  elsif v_regra.max_width_cm is not null and p_width_cm is not null and p_width_cm > v_regra.max_width_cm then
    v_bloqueio := 'tamanho';
  elsif v_regra.max_height_cm is not null and p_height_cm is not null and p_height_cm > v_regra.max_height_cm then
    v_bloqueio := 'tamanho';
  elsif v_regra.min_quantity is not null and coalesce(p_quantity, 0) < v_regra.min_quantity then
    v_bloqueio := 'quantidade_minima';
  elsif p_technique_group is not null and v_regra.technique_group is not null
        and lower(p_technique_group) <> lower(v_regra.technique_group) then
    v_bloqueio := 'tecnica_diferente';
  elsif v_regra.mode = 'inclusa' and v_extra is null then
    v_bloqueio := 'sem_preco_do_fornecedor';
  end if;

  return query select
    v_regra.mode,
    v_regra.included_text,
    case when v_regra.technique_group is null then '{}'::text[] else array[v_regra.technique_group] end,
    v_regra.supplier_lead_days,
    v_regra.min_quantity,
    v_regra.max_engravings,
    v_regra.max_colors,
    v_regra.max_width_cm,
    v_regra.max_height_cm,
    v_extra,
    v_regra.id,
    v_origem,
    v_bloqueio;
end;
$$;

comment on function public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric) is
  'Resolve a regra de gravacao do fornecedor para o item: modo, limites, prazo e acrescimo de venda. Nunca devolve o custo.';

revoke all on function public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric) from public, anon;
grant execute on function public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RLS e permissoes
-- ---------------------------------------------------------------------------
alter table public.engraving_supply_settings enable row level security;
alter table public.engraving_supply_rules enable row level security;
alter table public.engraving_supply_rules_history enable row level security;

revoke all on public.engraving_supply_settings from public, anon, authenticated;
grant select on public.engraving_supply_settings to authenticated;
grant update (enabled, extra_multiplier, updated_by)
  on public.engraving_supply_settings to authenticated;
grant all on public.engraving_supply_settings to service_role;

revoke all on public.engraving_supply_rules from public, anon, authenticated;
grant select, insert, update on public.engraving_supply_rules to authenticated;
grant all on public.engraving_supply_rules to service_role;

revoke all on public.engraving_supply_rules_history from public, anon, authenticated;
grant select on public.engraving_supply_rules_history to authenticated;
grant all on public.engraving_supply_rules_history to service_role;
grant usage, select on sequence public.engraving_supply_rules_history_id_seq to service_role;

drop policy if exists engraving_supply_settings_select on public.engraving_supply_settings;
create policy engraving_supply_settings_select on public.engraving_supply_settings
  for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists engraving_supply_settings_update on public.engraving_supply_settings;
create policy engraving_supply_settings_update on public.engraving_supply_settings
  for update to authenticated
  using (public.is_admin((select auth.uid())))
  with check (public.is_admin((select auth.uid())));

drop policy if exists engraving_supply_rules_select on public.engraving_supply_rules;
create policy engraving_supply_rules_select on public.engraving_supply_rules
  for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists engraving_supply_rules_insert on public.engraving_supply_rules;
create policy engraving_supply_rules_insert on public.engraving_supply_rules
  for insert to authenticated
  with check (public.is_admin((select auth.uid())));

drop policy if exists engraving_supply_rules_update on public.engraving_supply_rules;
create policy engraving_supply_rules_update on public.engraving_supply_rules
  for update to authenticated
  using (public.is_admin((select auth.uid())))
  with check (public.is_admin((select auth.uid())));

drop policy if exists engraving_supply_rules_history_select on public.engraving_supply_rules_history;
create policy engraving_supply_rules_history_select on public.engraving_supply_rules_history
  for select to authenticated using ((select auth.uid()) is not null);