-- Gravacao feita pelo fornecedor: o administrador diz em que caso o produto ja vem gravado, e o orcamento segue a regra.
--
-- Rollback: supabase/rollbacks/20270103221000_rollback.sql
--
-- Pedido do dono em 27/12/2026. Regra por fornecedor, grupo, produto e tecnica; a mais especifica vence.
-- "inclusa": o fornecedor entrega gravado. O preco do item parte do custo COM gravacao da faixa de quantidade, entao nao e
-- de graca para nos; o cliente ve "gravacao inclusa", sem linha separada. "custo": gravacao nossa, pela tabela, como hoje.
-- O vendedor pode gravar por fora, com motivo. O servidor confere a regra e o preco; orcamento pronto nao muda quando a
-- regra muda. Nasce desligada e sem nenhuma regra: aplicar nao muda nada. So liga depois do site novo no ar.
-- Depende de 20270103214000. Nada e apagado: regra se desliga. Reaplicavel.

do $$
begin
  if to_regprocedure('public.fn_quote_marcar_conferido(uuid, text, boolean)') is null then
    raise exception 'aplique antes a 20270103214000';
  end if;
end $$;

-- chave e multiplicador --------------------------------------------------------------------------------------------
-- desligada, nenhuma regra ativa entra e nenhuma vale: a tela antiga nao sabe cobrar o preco com gravacao.
-- multiplicador do acrescimo: vazio = o do proprio produto (venda sobre custo). So o administrador le, porque acrescimo
-- dividido pelo multiplicador e o custo.
create table if not exists public.engraving_supply_settings (
  singleton        boolean primary key default true check (singleton),
  enabled          boolean not null default false,
  extra_multiplier numeric(6, 3) check (extra_multiplier between 1 and 10),
  updated_by       uuid default auth.uid(),
  updated_at       timestamptz not null default now()
);
insert into public.engraving_supply_settings (singleton) values (true) on conflict do nothing;
comment on column public.engraving_supply_settings.enabled is
  'Liga a gravacao feita pelo fornecedor. So ligar com o site novo no ar.';
comment on column public.engraving_supply_settings.extra_multiplier is
  'Multiplica o custo da gravacao do fornecedor para chegar ao preco de venda. Vazio = o mesmo multiplicador do produto.';
drop trigger if exists trg_segundo_fator on public.engraving_supply_settings;
create trigger trg_segundo_fator before insert or update on public.engraving_supply_settings
  for each statement execute function public.fn_exige_segundo_fator();
drop trigger if exists trg_audit_engraving_supply_settings on public.engraving_supply_settings;
create trigger trg_audit_engraving_supply_settings after insert or update or delete on public.engraving_supply_settings
  for each row execute function public.fn_audit_row_change();
alter table public.engraving_supply_settings enable row level security;
revoke all on public.engraving_supply_settings from public, anon, authenticated, service_role;
grant select, update on public.engraving_supply_settings to service_role;
grant select, update (enabled, extra_multiplier, updated_by, updated_at) on public.engraving_supply_settings to authenticated;
drop policy if exists engraving_supply_settings_ler on public.engraving_supply_settings;
create policy engraving_supply_settings_ler on public.engraving_supply_settings for select to authenticated
  using (public.is_admin((select auth.uid())));
drop policy if exists engraving_supply_settings_alterar on public.engraving_supply_settings;
create policy engraving_supply_settings_alterar on public.engraving_supply_settings for update to authenticated
  using (public.is_admin((select auth.uid()))) with check (public.is_admin((select auth.uid())));

-- regras -----------------------------------------------------------------------------------------------------------
create table if not exists public.engraving_supply_rules (
  id                 uuid primary key default gen_random_uuid(),
  supplier_id        uuid not null references public.suppliers(id) on delete restrict,
  product_group_id   uuid references public.product_groups(id) on delete restrict,
  product_id         uuid references public.products(id) on delete restrict,
  technique_group    text,
  mode               text not null check (mode in ('inclusa', 'custo')),
  included_text      text check (char_length(included_text) <= 300),
  price_source       text not null default 'fornecedor' check (price_source in ('fornecedor', 'percentual', 'sem_acrescimo')),
  price_percent      numeric(6, 2) check (price_percent between 0 and 100),
  min_quantity       integer check (min_quantity > 0),
  max_engravings     integer not null default 1 check (max_engravings between 1 and 10),
  max_colors         integer check (max_colors > 0),
  max_width_cm       numeric(8, 2) check (max_width_cm > 0),
  max_height_cm      numeric(8, 2) check (max_height_cm > 0),
  supplier_lead_days integer check (supplier_lead_days between 0 and 365),
  valid_from         date not null default current_date,
  valid_until        date,
  is_active          boolean not null default true,
  note               text check (char_length(note) <= 1000),
  created_by         uuid default auth.uid(),
  updated_by         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint engraving_supply_rules_um_alvo check (product_id is null or product_group_id is null),
  constraint engraving_supply_rules_periodo check (valid_until is null or valid_until >= valid_from),
  constraint engraving_supply_rules_percentual check ((price_source = 'percentual') = (price_percent is not null))
);
comment on table public.engraving_supply_rules is
  'Quando o fornecedor entrega o produto ja gravado. Vence a regra mais especifica: produto e tecnica, produto, grupo e tecnica, grupo, fornecedor e tecnica, fornecedor.';
create index if not exists engraving_supply_rules_alvo_idx
  on public.engraving_supply_rules (supplier_id, product_id, product_group_id) where is_active;

create table if not exists public.engraving_supply_rules_history (
  id         bigint generated always as identity primary key,
  rule_id    uuid not null references public.engraving_supply_rules(id) on delete restrict,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  old_data   jsonb,
  new_data   jsonb not null
);
create index if not exists engraving_supply_rules_history_rule_idx
  on public.engraving_supply_rules_history (rule_id, changed_at desc);

create or replace function public.fn_engraving_rule_confere()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by; new.created_at := old.created_at;
  else
    new.created_by := coalesce(auth.uid(), new.created_by);
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by); new.updated_at := now();
  new.price_source := coalesce(new.price_source, 'fornecedor');
  if new.product_id is not null and not exists (select 1 from products where id = new.product_id and supplier_id = new.supplier_id) then
    raise exception 'O produto da regra não é deste fornecedor.' using errcode = '23514';
  end if;
  if new.technique_group is not null
     and not exists (select 1 from tabela_preco_gravacao_oficial where grupo_tecnica = new.technique_group) then
    raise exception 'Técnica "%" não existe na tabela de gravação.', new.technique_group using errcode = '23514';
  end if;
  if new.is_active then
    if not coalesce((select enabled from engraving_supply_settings), false) then
      raise exception 'A gravação feita pelo fornecedor ainda está desligada. Ligue depois que o site novo estiver no ar.'
        using errcode = '23514', hint = 'gravacao_fornecedor_desligada';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('engraving_supply_rules:' || new.supplier_id, 0));
    if exists (
      select 1 from engraving_supply_rules r
       where r.id <> new.id and r.is_active and r.supplier_id = new.supplier_id
         and r.product_id is not distinct from new.product_id
         and r.product_group_id is not distinct from new.product_group_id
         and r.technique_group is not distinct from new.technique_group
         and daterange(r.valid_from, r.valid_until, '[]') && daterange(new.valid_from, new.valid_until, '[]')) then
      raise exception 'Já existe uma regra ativa para o mesmo alvo neste período.' using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;
create or replace function public.fn_engraving_rule_historico()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'INSERT' or to_jsonb(old) - 'updated_at' - 'updated_by' is distinct from to_jsonb(new) - 'updated_at' - 'updated_by' then
    insert into engraving_supply_rules_history (rule_id, changed_by, old_data, new_data)
    values (new.id, auth.uid(), case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  end if;
  return null;
end;
$$;
revoke all on function public.fn_engraving_rule_confere() from public, anon, authenticated;
revoke all on function public.fn_engraving_rule_historico() from public, anon, authenticated;
drop trigger if exists trg_engraving_rule_confere on public.engraving_supply_rules;
create trigger trg_engraving_rule_confere before insert or update on public.engraving_supply_rules
  for each row execute function public.fn_engraving_rule_confere();
drop trigger if exists trg_engraving_rule_historico on public.engraving_supply_rules;
create trigger trg_engraving_rule_historico after insert or update on public.engraving_supply_rules
  for each row execute function public.fn_engraving_rule_historico();
drop trigger if exists trg_segundo_fator on public.engraving_supply_rules;
create trigger trg_segundo_fator before insert or update on public.engraving_supply_rules
  for each statement execute function public.fn_exige_segundo_fator();

alter table public.engraving_supply_rules enable row level security;
alter table public.engraving_supply_rules_history enable row level security;
revoke all on public.engraving_supply_rules, public.engraving_supply_rules_history from public, anon, authenticated, service_role;
grant select, insert, update on public.engraving_supply_rules to authenticated, service_role;
grant select on public.engraving_supply_rules_history to authenticated, service_role;
-- o vendedor recebe a decisao por fn_gravacao_do_item; a regra em si tem anotacao interna
drop policy if exists engraving_supply_rules_ler on public.engraving_supply_rules;
create policy engraving_supply_rules_ler on public.engraving_supply_rules for select to authenticated
  using (public.is_admin((select auth.uid())));
drop policy if exists engraving_supply_rules_criar on public.engraving_supply_rules;
create policy engraving_supply_rules_criar on public.engraving_supply_rules for insert to authenticated
  with check (public.is_admin((select auth.uid())));
drop policy if exists engraving_supply_rules_alterar on public.engraving_supply_rules;
create policy engraving_supply_rules_alterar on public.engraving_supply_rules for update to authenticated
  using (public.is_admin((select auth.uid()))) with check (public.is_admin((select auth.uid())));
drop policy if exists engraving_supply_rules_history_ler on public.engraving_supply_rules_history;
create policy engraving_supply_rules_history_ler on public.engraving_supply_rules_history for select to authenticated
  using (public.is_admin((select auth.uid())));

-- numero do cadastro do fornecedor: valor em texto conta como nao informado, em vez de virar erro com o custo escrito
create or replace function public.fn_numero_do_json(p_valor jsonb)
returns numeric
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$ select case when jsonb_typeof(p_valor) = 'number' then (p_valor #>> '{}')::numeric end $$;

-- o que o fornecedor informa: texto, tecnicas, quantidade minima e custo da gravacao na faixa. So o servidor le.
create or replace function public.fn_gravacao_do_fornecedor(p_product_id uuid, p_quantity integer)
returns table (texto text, tecnicas text[], minimo integer, custo_gravacao numeric)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with bruto as (
    select r.raw_data as d
      from products p
      join supplier_products_raw r on r.supplier_id = p.supplier_id and r.supplier_reference = p.supplier_reference
     where p.id = p_product_id
  ), faixas as (
    select fn_numero_do_json(d -> ('grade_preco_qtd' || n)) as qtd,
           fn_numero_do_json(d -> ('grade_preco_com_gravacao_sem_impostos_qtd' || n))
             - fn_numero_do_json(d -> ('grade_preco_sem_gravacao_sem_impostos_qtd' || n)) as custo
      from bruto, generate_series(1, 5) n
  )
  select nullif(btrim(d ->> 'tipo_gravacao'), ''),
         array(select t.g from (values ('laser', 'LASER'), ('laser', 'LASER_CO2'), ('laser', 'LASER_UV'),
                                       ('silk|serigraf', 'SERIGRAFIA'), ('digital', 'UV_DIGITAL')) t(busca, g)
                where d ->> 'tipo_gravacao' ~* t.busca),
         coalesce((select min(qtd) from faixas where custo is not null), fn_numero_do_json(d -> 'quantidade_minima_sugerida'))::integer,
         coalesce((select custo from faixas where custo is not null and qtd <= p_quantity order by qtd desc limit 1),
                  case when not exists (select 1 from faixas where custo is not null) then
                    fn_numero_do_json(d -> 'preco_com_gravacao_sem_impostos') - fn_numero_do_json(d -> 'preco_sem_gravacao_sem_impostos') end)
    from bruto;
$$;
revoke all on function public.fn_gravacao_do_fornecedor(uuid, integer) from public, anon, authenticated;

create or replace function public.fn_gravacao_do_item(
  p_product_id uuid, p_variant_id uuid default null, p_technique_group text default null, p_quantity integer default 1,
  p_colors integer default null, p_width_cm numeric default null, p_height_cm numeric default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_prod record;
  v_regra engraving_supply_rules%rowtype;
  v_forn record;
  v_min integer;
  v_extra numeric;
  v_bloqueio text;
  v_origem text;
begin
  select id, supplier_id, sale_price, cost_price into v_prod from products where id = p_product_id;
  if not found or not coalesce((select enabled from engraving_supply_settings), false) then
    return jsonb_build_object('mode', 'custo', 'origem', 'padrao');
  end if;
  select r.* into v_regra
    from engraving_supply_rules r
   where r.supplier_id = v_prod.supplier_id and r.is_active and current_date >= r.valid_from
     and (r.valid_until is null or current_date <= r.valid_until)
     and (r.product_id is null or r.product_id = p_product_id)
     and (r.product_group_id is null or exists (
           select 1 from product_group_members m
            where m.product_group_id = r.product_group_id and m.product_id::text = p_product_id::text))
     and (r.technique_group is null or r.technique_group = p_technique_group)
   order by (r.product_id is not null) desc, (r.product_group_id is not null) desc, (r.technique_group is not null) desc,
            r.created_at, r.id
   limit 1;
  if not found then
    return jsonb_build_object('mode', 'custo', 'origem', 'padrao');
  end if;
  v_origem := case when v_regra.product_id is not null then 'produto' when v_regra.product_group_id is not null then 'grupo'
                   else 'fornecedor' end || case when v_regra.technique_group is not null then '_tecnica' else '' end;
  if v_regra.mode = 'custo' then
    return jsonb_build_object('mode', 'custo', 'rule_id', v_regra.id, 'origem', v_origem);
  end if;

  select * into v_forn from fn_gravacao_do_fornecedor(p_product_id, p_quantity);
  v_min := coalesce(v_regra.min_quantity, v_forn.minimo);
  v_bloqueio := case
    when v_forn.texto ~* '^sem grava' then 'fornecedor_nao_grava'
    when v_min is not null and coalesce(p_quantity, 0) < v_min then 'quantidade_minima'
    when p_technique_group is not null and v_regra.technique_group is null
         and cardinality(v_forn.tecnicas) > 0 and p_technique_group <> all (v_forn.tecnicas) then 'tecnica_diferente'
    when p_colors > v_regra.max_colors then 'cores'
    when p_width_cm > v_regra.max_width_cm or p_height_cm > v_regra.max_height_cm then 'tamanho'
    when v_regra.price_source = 'fornecedor'
         and (v_forn.custo_gravacao is null or v_forn.custo_gravacao < 0 or coalesce(v_prod.cost_price, 0) <= 0)
      then 'sem_preco_do_fornecedor'
    -- nem a regra nem o fornecedor dizem a tecnica: o administrador precisa escrever na regra
    when v_regra.technique_group is null and coalesce(cardinality(v_forn.tecnicas), 0) = 0 then 'tecnica_nao_informada'
  end;
  if v_bloqueio is null then
    v_extra := round(case v_regra.price_source
      when 'fornecedor' then v_forn.custo_gravacao
        * coalesce((select extra_multiplier from engraving_supply_settings), v_prod.sale_price / v_prod.cost_price)
      when 'percentual' then v_prod.sale_price * v_regra.price_percent / 100
      else 0 end, 2);
  end if;
  return jsonb_build_object(
    'mode', 'inclusa', 'rule_id', v_regra.id, 'origem', v_origem, 'bloqueio', v_bloqueio, 'sale_unit_extra', v_extra,
    'included_text', coalesce(v_regra.included_text, v_forn.texto), 'technique_groups', to_jsonb(coalesce(v_forn.tecnicas, '{}')),
    'min_quantity', v_min, 'max_engravings', v_regra.max_engravings, 'max_colors', v_regra.max_colors,
    'max_width_cm', v_regra.max_width_cm, 'max_height_cm', v_regra.max_height_cm, 'supplier_lead_days', v_regra.supplier_lead_days);
end;
$$;
revoke all on function public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric) from public, anon;
grant execute on function public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric) to authenticated, service_role;
comment on function public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric) is
  'Quem grava este produto e quanto entra no preco de venda. bloqueio preenchido = ha regra, mas nao vale neste caso. Nunca devolve custo.';

-- orcamento --------------------------------------------------------------------------------------------------------
alter table public.quote_items add column if not exists engraving_source text;
alter table public.quote_items add column if not exists engraving_technique_group text;
alter table public.quote_items add column if not exists engraving_reason text;
alter table public.quote_items add column if not exists engraving_reason_text text;
alter table public.quote_items add column if not exists engraving_rule_id uuid references public.engraving_supply_rules(id) on delete restrict;
alter table public.quote_items add column if not exists engraving_sale_unit_extra numeric(12, 2);
alter table public.quote_items add column if not exists engraving_included_text text;
alter table public.quote_items add column if not exists engraving_terms jsonb;
comment on column public.quote_items.engraving_terms is
  'O que o fornecedor grava neste item, guardado na hora: tecnicas aceitas, limites e prazo dele. A regra pode mudar depois; o item nao.';
-- o pedido leva quem grava
alter table public.order_items add column if not exists engraving_source text;
alter table public.order_items add column if not exists engraving_included_text text;
alter table public.quote_items drop constraint if exists quote_items_engraving_source_check;
alter table public.quote_items add constraint quote_items_engraving_source_check check (engraving_source in ('fornecedor', 'promo'));
alter table public.quote_items drop constraint if exists quote_items_engraving_reason_check;
alter table public.quote_items add constraint quote_items_engraving_reason_check
  check (engraving_reason in ('prazo', 'tecnica', 'outro'));
alter table public.quote_items drop constraint if exists quote_items_engraving_reason_text_check;
alter table public.quote_items add constraint quote_items_engraving_reason_text_check check (char_length(engraving_reason_text) <= 300);
alter table public.quote_item_personalizations add column if not exists supplier_engraved boolean not null default false;
comment on column public.quote_item_personalizations.supplier_engraved is
  'Esta gravacao ja vem do fornecedor (gravacao_externa no kit de eventos).';

-- preco de venda do item, com a gravacao do fornecedor quando ela vale
create or replace function public.fn_preco_venda_do_item(p_product_id uuid, p_source text, p_technique_group text, p_quantity integer)
returns numeric
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_preco numeric;
  v_grav jsonb;
begin
  select sale_price into v_preco from products where id = p_product_id;
  if p_source = 'fornecedor' then
    v_grav := fn_gravacao_do_item(p_product_id, null, p_technique_group, p_quantity);
    if v_grav ->> 'mode' <> 'inclusa' or v_grav ->> 'bloqueio' is not null then
      raise exception 'A gravação pelo fornecedor não vale para este item: %.', case coalesce(v_grav ->> 'bloqueio', '')
          when 'quantidade_minima' then format('a quantidade mínima é %s', v_grav ->> 'min_quantity')
          when 'tecnica_diferente' then 'o fornecedor não faz esta técnica'
          when 'tecnica_nao_informada' then 'a regra precisa dizer a técnica, porque o fornecedor não informa'
          when 'fornecedor_nao_grava' then 'o fornecedor não grava este produto'
          when 'sem_preco_do_fornecedor' then 'o fornecedor não informou o preço com gravação'
          else 'não há regra para ele' end
        using errcode = '23514', hint = 'gravacao_fornecedor';
    end if;
    v_preco := v_preco + (v_grav ->> 'sale_unit_extra')::numeric;
  end if;
  return round(v_preco, 2);
end;
$$;
revoke all on function public.fn_preco_venda_do_item(uuid, text, text, integer) from public, anon, authenticated;

-- tecnicas que o fornecedor faz neste item pela mesma regra (outra regra pode ter outro preco)
create or replace function public.fn_gravacao_condicoes(p_product_id uuid, p_variant_id uuid, p_quantity integer, p_grav jsonb)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'technique_groups', coalesce((
      select jsonb_agg(t.g order by t.g)
        from (select distinct grupo_tecnica as g from tabela_preco_gravacao_oficial where grupo_tecnica is not null) t,
             lateral (select fn_gravacao_do_item(p_product_id, p_variant_id, t.g, p_quantity) as x) y
       where y.x ->> 'rule_id' = p_grav ->> 'rule_id' and y.x ->> 'mode' = 'inclusa' and y.x ->> 'bloqueio' is null), '[]'),
    'max_engravings', p_grav -> 'max_engravings', 'max_colors', p_grav -> 'max_colors',
    'max_width_cm', p_grav -> 'max_width_cm', 'max_height_cm', p_grav -> 'max_height_cm',
    'supplier_lead_days', p_grav -> 'supplier_lead_days');
$$;
revoke all on function public.fn_gravacao_condicoes(uuid, uuid, integer, jsonb) from public, anon, authenticated;

-- a gravacao escrita no orcamento e de uma tecnica aceita? area, nome e codigo: todos os que disserem algo tem de concordar
create or replace function public.fn_gravacao_tecnica_aceita(
  p_terms jsonb, p_product_id uuid, p_technique_id uuid, p_technique_name text, p_notes text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with sinais as (
    select t.grupo_tecnica as g
      from print_area_techniques a join tabela_preco_gravacao_oficial t on t.id = a.tabela_preco_id
     where a.id = p_technique_id and a.product_id = p_product_id
    union all
    select t.grupo_tecnica from tabela_preco_gravacao_oficial t
     where fn_texto_sem_enfeite(t.nome) = fn_texto_sem_enfeite(p_technique_name)
    union all
    select t.grupo_tecnica from tabela_preco_gravacao_oficial t
     where t.codigo_tabela <> '' and coalesce(p_notes, '') like '%' || t.codigo_tabela || '%'
    union all
    -- nome que nao existe na tabela nao e tecnica nenhuma
    select null where nullif(btrim(p_technique_name), '') is not null and not exists (
      select 1 from tabela_preco_gravacao_oficial t where fn_texto_sem_enfeite(t.nome) = fn_texto_sem_enfeite(p_technique_name))
  )
  select coalesce(bool_and(g is not null and coalesce(p_terms -> 'technique_groups', '[]') ? g), false) from sinais;
$$;
revoke all on function public.fn_gravacao_tecnica_aceita(jsonb, uuid, uuid, text, text) from public, anon, authenticated;

-- a gravacao cabe no que o fornecedor inclui: tecnica, quantas ate aqui, cores e tamanho; em branco com limite nao cabe
create or replace function public.fn_gravacao_inclusa(
  p_terms jsonb, p_product_id uuid, p_technique_id uuid, p_technique_name text, p_notes text,
  p_posicoes bigint, p_colors integer, p_width_cm numeric, p_height_cm numeric)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(
    p_posicoes <= (p_terms ->> 'max_engravings')::integer
    and (p_terms ->> 'max_colors' is null or p_colors between 1 and (p_terms ->> 'max_colors')::integer)
    and (p_terms ->> 'max_width_cm' is null or p_width_cm between 0.01 and (p_terms ->> 'max_width_cm')::numeric)
    and (p_terms ->> 'max_height_cm' is null or p_height_cm between 0.01 and (p_terms ->> 'max_height_cm')::numeric)
    and fn_gravacao_tecnica_aceita(p_terms, p_product_id, p_technique_id, p_technique_name, p_notes), false);
$$;
revoke all on function public.fn_gravacao_inclusa(jsonb, uuid, uuid, text, text, bigint, integer, numeric, numeric)
  from public, anon, authenticated;

create or replace function public.fn_quote_items_gravacao()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_grav jsonb;
  v_preco numeric;
  v_mudou boolean := tg_op = 'INSERT';
begin
  if not v_mudou then
    v_mudou := (new.product_id, new.engraving_source, new.engraving_technique_group, new.quantity)
      is distinct from (old.product_id, old.engraving_source, old.engraving_technique_group, old.quantity);
  end if;
  if new.engraving_source is distinct from 'fornecedor' then
    new.engraving_rule_id := null; new.engraving_sale_unit_extra := null; new.engraving_included_text := null;
    new.engraving_terms := null;
    if new.engraving_source is null then
      new.engraving_reason := null; new.engraving_reason_text := null; new.engraving_technique_group := null;
    elsif new.engraving_reason is null
       or (new.engraving_reason = 'outro' and nullif(btrim(new.engraving_reason_text), '') is null) then
      raise exception 'Diga por que a gravação não será a do fornecedor.' using errcode = '23514', hint = 'gravacao_fornecedor';
    end if;
  elsif v_mudou then
    if new.product_id is null then
      raise exception 'Item digitado à mão não tem gravação do fornecedor.' using errcode = '23514', hint = 'gravacao_fornecedor';
    end if;
    v_preco := fn_preco_venda_do_item(new.product_id, 'fornecedor', new.engraving_technique_group, new.quantity);
    v_grav := fn_gravacao_do_item(new.product_id, new.product_variant_id, new.engraving_technique_group, new.quantity);
    new.engraving_rule_id := (v_grav ->> 'rule_id')::uuid;
    new.engraving_sale_unit_extra := (v_grav ->> 'sale_unit_extra')::numeric;
    new.engraving_included_text := left(v_grav ->> 'included_text', 300);
    new.engraving_terms := fn_gravacao_condicoes(new.product_id, new.product_variant_id, new.quantity, v_grav);
    new.engraving_reason := null; new.engraving_reason_text := null;
  else
    -- orcamento pronto nao muda quando a regra muda, nem por quem mexe no campo por fora
    new.engraving_rule_id := old.engraving_rule_id; new.engraving_sale_unit_extra := old.engraving_sale_unit_extra;
    new.engraving_included_text := old.engraving_included_text; new.engraving_terms := old.engraving_terms;
    new.engraving_reason := null; new.engraving_reason_text := null;
  end if;
  -- entrou, saiu ou mudou a gravacao do fornecedor: o preco do item tem de acompanhar
  if v_mudou and new.product_id is not null and auth.uid() is not null and not is_supervisor_or_above(auth.uid())
     and (new.engraving_source = 'fornecedor' or (tg_op = 'UPDATE' and old.engraving_source = 'fornecedor')) then
    v_preco := coalesce(v_preco, fn_preco_venda_do_item(new.product_id, new.engraving_source, new.engraving_technique_group, new.quantity));
    if new.unit_price is distinct from v_preco then
      raise exception 'O preço de "%" com esta gravação é %. Atualize o item antes de salvar.', new.product_name, v_preco
        using errcode = '23514', hint = 'gravacao_fornecedor';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.fn_quote_items_gravacao() from public, anon, authenticated;
drop trigger if exists trg_quote_items_gravacao on public.quote_items;
create trigger trg_quote_items_gravacao before insert or update on public.quote_items
  for each row execute function public.fn_quote_items_gravacao();

CREATE OR REPLACE FUNCTION public.create_quote_transactional(_quote jsonb, _items jsonb)
 RETURNS quotes
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _new_quote    public.quotes;
  _new_quote_id uuid;
  _item         jsonb;
  _pers         jsonb;
  _new_item_id  uuid;
  _actor_id     uuid;
  _variant_id   uuid;
  _product_id   uuid;
  _selection_valid boolean;
  _uid          uuid := auth.uid();
  _org_id       uuid := nullif(_quote->>'organization_id', '')::uuid;
  _seller_id    uuid := nullif(_quote->>'seller_id', '')::uuid;
BEGIN
  IF jsonb_typeof(coalesce(_quote, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION '_quote must be a JSON object' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(coalesce(_items, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION '_items must be a JSON array' USING ERRCODE = '22023';
  END IF;
  -- Usuários autenticados só podem usar uma organização à qual pertencem.
  -- Chamadas internas sem auth.uid() preservam os IDs explícitos e continuam
  -- sujeitas ao contexto/RLS do chamador porque a função é SECURITY INVOKER.
  IF _uid IS NOT NULL THEN
    IF _org_id IS NULL OR NOT public.user_is_org_member(_org_id) THEN
      SELECT uo.organization_id
      INTO _org_id
      FROM public.user_organizations uo
      WHERE uo.user_id = _uid
      ORDER BY uo.created_at ASC, uo.organization_id ASC
      LIMIT 1;
    END IF;

    IF _seller_id IS NULL THEN
      _seller_id := _uid;
    END IF;
  END IF;

  IF _org_id IS NULL THEN
    RAISE EXCEPTION 'Não foi possível determinar a organização do orçamento: usuário sem organização vinculada.'
      USING ERRCODE = '23502';
  END IF;

  -- P0: preço conferido contra o catálogo antes de qualquer escrita. Recusa
  -- aqui aborta a transação, então nenhum orçamento parcial fica gravado.
  -- Só para chamadas autenticadas via RPC (mesma guarda do bloco acima) --
  -- chamadas internas sem auth.uid() continuam sujeitas ao contexto/RLS do
  -- chamador, como já documentado.
  IF _uid IS NOT NULL THEN
    PERFORM public.fn_quote_assert_server_price(_items);
    PERFORM public.fn_quote_assert_personalization_price(_items);
  END IF;

  INSERT INTO public.quotes (
    quote_number, client_id, contact_id,
    client_name, client_email, client_phone, client_company, client_cnpj,
    seller_id, created_by, organization_id, status,
    subtotal, discount_percent, discount_amount, total, negotiation_markup_percent,
    payment_method, payment_terms, delivery_time, shipping_type, shipping_cost,
    freight_plan, freight_mix_mode, show_freight_plan_to_client,
    notes, internal_notes, valid_until, estimated_delivery_days
  )
  VALUES (
    coalesce(_quote->>'quote_number', ''),
    nullif(_quote->>'client_id', '')::uuid,
    nullif(_quote->>'contact_id', '')::uuid,
    coalesce(_quote->>'client_name', ''),
    _quote->>'client_email',
    _quote->>'client_phone',
    _quote->>'client_company',
    nullif(_quote->>'client_cnpj', ''),
    _seller_id,
    coalesce(_uid, _seller_id),
    _org_id,
    coalesce(_quote->>'status', 'draft'),
    coalesce((_quote->>'subtotal')::numeric, 0),
    coalesce((_quote->>'discount_percent')::numeric, 0),
    coalesce((_quote->>'discount_amount')::numeric, 0),
    coalesce((_quote->>'total')::numeric, 0),
    coalesce((_quote->>'negotiation_markup_percent')::numeric, 0),
    _quote->>'payment_method',
    _quote->>'payment_terms',
    _quote->>'delivery_time',
    _quote->>'shipping_type',
    coalesce((_quote->>'shipping_cost')::numeric, 0),
    CASE WHEN _quote ? 'freight_plan' THEN nullif(_quote->>'freight_plan', '')::jsonb END,
    nullif(_quote->>'freight_mix_mode', ''),
    coalesce((_quote->>'show_freight_plan_to_client')::boolean, false),
    _quote->>'notes',
    _quote->>'internal_notes',
    nullif(_quote->>'valid_until', '')::date,
    nullif(_quote->>'estimated_delivery_days', '')::integer
  )
  RETURNING * INTO _new_quote;

  _new_quote_id := _new_quote.id;

  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    IF jsonb_typeof(_item) <> 'object' THEN
      RAISE EXCEPTION 'Each quote item must be a JSON object' USING ERRCODE = '22023';
    END IF;

    _product_id := nullif(_item->>'product_id', '')::uuid;
    _selection_valid := false;
    -- GUARD: identidade explícita; nunca inferir variante por SKU/cor. Linhas
    -- novas só aceitam produto/variante ativos. A FK mantém a identidade;
    -- endurecimento contra reassociação de product_id requer FK composta separada.
    _variant_id := nullif(_item->>'product_variant_id', '')::uuid;
    IF _variant_id IS NOT NULL THEN
      SELECT true INTO _selection_valid FROM public.product_variants v
      JOIN public.products p ON p.id=v.product_id
      WHERE v.id=_variant_id AND v.product_id=_product_id AND v.is_active
        AND p.is_active AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL
      ;
      IF NOT coalesce(_selection_valid,false) THEN
        RAISE EXCEPTION 'Selected variant is inactive or does not belong to an active quoted product'
          USING ERRCODE = '23503';
      END IF;
    ELSIF _product_id IS NOT NULL THEN
      SELECT true INTO _selection_valid FROM public.products p
      WHERE p.id=_product_id AND p.is_active
        AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL
      ;
      IF NOT coalesce(_selection_valid,false) THEN
        RAISE EXCEPTION 'Selected product is inactive or deleted' USING ERRCODE='23503';
      END IF;
    END IF;
    IF _item ? 'artwork_urls' THEN
      IF jsonb_typeof(_item->'artwork_urls') <> 'array' OR jsonb_array_length(_item->'artwork_urls') > 20
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'artwork_urls') e
           WHERE jsonb_typeof(e)<>'string' OR length(trim(both '"' from e::text))>2048 OR trim(both '"' from e::text) ~ '[[:space:]]') THEN
        RAISE EXCEPTION 'artwork_urls must contain at most 20 safe strings' USING ERRCODE='22023';
      END IF;
    END IF;
    IF _item ? 'mockup_urls' THEN
      IF jsonb_typeof(_item->'mockup_urls') <> 'array' OR jsonb_array_length(_item->'mockup_urls') > 20
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'mockup_urls') e
           WHERE jsonb_typeof(e)<>'string' OR length(trim(both '"' from e::text))>2048 OR trim(both '"' from e::text) ~ '[[:space:]]') THEN
        RAISE EXCEPTION 'mockup_urls must contain at most 20 safe strings' USING ERRCODE='22023';
      END IF;
    END IF;
    IF _item ? 'personalizations' THEN
      IF jsonb_typeof(_item->'personalizations') <> 'array' THEN
        RAISE EXCEPTION 'personalizations must be a JSON array' USING ERRCODE='22023';
      END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'personalizations') p WHERE jsonb_typeof(p)<>'object') THEN
        RAISE EXCEPTION 'Each personalization must be a JSON object' USING ERRCODE='22023';
      END IF;
    END IF;

    INSERT INTO public.quote_items (
      quote_id, product_id, product_name, product_description, product_sku, product_image_url,
      has_personalization, personalization_config, personalization_cost,
      mockup_urls, artwork_urls, quantity, unit_price, subtotal,
      discount_percentage, discount_amount,
      color_name, color_hex, size_code, gender,
      sort_order, notes, kit_group_id, kit_name,
      price_confirmed_at, price_updated_at, price_freshness_threshold_days,
      bitrix_product_id, selected_packaging_id, selected_packaging_name,
      selected_packaging_unit_cost, product_variant_id,
      engraving_source, engraving_technique_group, engraving_reason, engraving_reason_text
    )
    VALUES (
      _new_quote_id,
      _product_id,
      _item->>'product_name',
      _item->>'product_description',
      _item->>'product_sku',
      _item->>'product_image_url',
      coalesce((_item->>'has_personalization')::boolean,false),
      _item->'personalization_config',
      coalesce((_item->>'personalization_cost')::numeric,0),
      coalesce(_item->'mockup_urls','[]'::jsonb),
      coalesce(_item->'artwork_urls','[]'::jsonb),
      coalesce((_item->>'quantity')::integer, 0),
      coalesce((_item->>'unit_price')::numeric, 0),
      coalesce((_item->>'subtotal')::numeric, 0),
      coalesce((_item->>'discount_percentage')::numeric, 0),
      coalesce((_item->>'discount_amount')::numeric, 0),
      _item->>'color_name',
      _item->>'color_hex',
      nullif(_item->>'size_code', ''),
      nullif(_item->>'gender', ''),
      coalesce((_item->>'sort_order')::integer, 0),
      _item->>'notes',
      nullif(_item->>'kit_group_id', '')::uuid,
      nullif(_item->>'kit_name', ''),
      nullif(_item->>'price_confirmed_at', '')::timestamptz,
      nullif(_item->>'price_updated_at', '')::timestamptz,
      coalesce(nullif(_item->>'price_freshness_threshold_days', '')::integer, 60),
      nullif(_item->>'bitrix_product_id', ''),
      nullif(_item->>'selected_packaging_id','')::uuid,
      _item->>'selected_packaging_name',
      nullif(_item->>'selected_packaging_unit_cost','')::numeric,
      _variant_id,
      nullif(_item->>'engraving_source',''),
      nullif(_item->>'engraving_technique_group',''),
      nullif(_item->>'engraving_reason',''),
      nullif(_item->>'engraving_reason_text','')
    )
    RETURNING id INTO _new_item_id;

    FOR _pers IN
      SELECT value
      FROM jsonb_array_elements(coalesce(_item->'personalizations', '[]'::jsonb))
    LOOP
      INSERT INTO public.quote_item_personalizations (
        quote_item_id, technique_id, technique_name,
        location_code, location_name,
        personalized_quantity, colors_count, positions_count,
        area_cm2, width_cm, height_cm,
        setup_cost, unit_cost, total_cost, notes, supplier_engraved
      )
      VALUES (
        _new_item_id,
        nullif(_pers->>'technique_id', '')::uuid,
        _pers->>'technique_name',
        _pers->>'location_code',
        _pers->>'location_name',
        nullif(_pers->>'personalized_quantity', '')::integer,
        coalesce((_pers->>'colors_count')::integer, 1),
        coalesce((_pers->>'positions_count')::integer, 1),
        nullif(_pers->>'area_cm2', '')::numeric,
        nullif(_pers->>'width_cm', '')::numeric,
        nullif(_pers->>'height_cm', '')::numeric,
        coalesce((_pers->>'setup_cost')::numeric, 0),
        coalesce((_pers->>'unit_cost')::numeric, 0),
        coalesce((_pers->>'total_cost')::numeric, 0),
        _pers->>'notes',
        coalesce((_pers->>'supplier_engraved')::boolean, false)
      );
    END LOOP;
  END LOOP;

  SELECT * INTO _new_quote FROM public.quotes WHERE id = _new_quote_id;

  _actor_id := coalesce(_uid, _seller_id);
  IF _actor_id IS NOT NULL THEN
    INSERT INTO public.quote_history (quote_id, user_id, action, description, metadata)
    VALUES (
      _new_quote_id,
      _actor_id,
      'created',
      format(
        'Orçamento %s criado com %s item(s) via RPC',
        _new_quote.quote_number,
        (SELECT count(*) FROM public.quote_items WHERE quote_id = _new_quote_id)
      ),
      jsonb_build_object(
        'status', _new_quote.status,
        'subtotal', _new_quote.subtotal,
        'total', _new_quote.total,
        'markup', _new_quote.negotiation_markup_percent,
        'n_items', (SELECT count(*) FROM public.quote_items WHERE quote_id = _new_quote_id)
      )
    );
  END IF;

  RETURN _new_quote;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer DEFAULT NULL::integer)
 RETURNS quotes
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _updated_quote public.quotes;
  _current_version integer;
  _prev_status text;
  _prev_total numeric;
  _item jsonb;
  _pers jsonb;
  _item_id uuid;
  _actor_id uuid;
  _action text;
  _desc text;
  _variant_id uuid;
  _effective_product_id uuid;
  _existing public.quote_items%ROWTYPE;
  _seen_ids uuid[] := '{}'::uuid[];
  _removed_ids uuid[] := '{}'::uuid[];
  _matches integer;
  _selection_valid boolean;
BEGIN
  IF jsonb_typeof(coalesce(_quote_patch,'{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION '_quote_patch must be a JSON object' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(coalesce(_items,'[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION '_items must be a JSON array' USING ERRCODE='22023';
  END IF;
  IF _quote_patch ? '_removed_item_ids' THEN
    IF jsonb_typeof(_quote_patch->'_removed_item_ids') <> 'array' THEN
      RAISE EXCEPTION '_removed_item_ids must be a JSON array' USING ERRCODE='22023';
    END IF;
    BEGIN
      SELECT coalesce(array_agg(value::text::uuid),'{}'::uuid[])
      INTO _removed_ids
      FROM jsonb_array_elements_text(_quote_patch->'_removed_item_ids');
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION '_removed_item_ids contains an invalid UUID' USING ERRCODE='22023';
    END;
    IF cardinality(_removed_ids) <> cardinality(ARRAY(SELECT DISTINCT unnest(_removed_ids))) THEN
      RAISE EXCEPTION '_removed_item_ids contains duplicates' USING ERRCODE='22023';
    END IF;
  END IF;

  SELECT version,status,total INTO _current_version,_prev_status,_prev_total
  FROM public.quotes WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado: %',_quote_id USING ERRCODE='P0002'; END IF;
  IF auth.uid() IS NOT NULL AND _expected_version IS NULL THEN
    RAISE EXCEPTION '_expected_version is required for authenticated updates' USING ERRCODE='22023';
  END IF;
  IF _expected_version IS NOT NULL AND _current_version <> _expected_version THEN
    RAISE EXCEPTION 'Outra pessoa mudou este orçamento. Abra de novo para ver a versão atual.' USING ERRCODE='PT409';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(_removed_ids) rid
    WHERE NOT EXISTS (SELECT 1 FROM public.quote_items qi WHERE qi.id=rid AND qi.quote_id=_quote_id)
  ) THEN RAISE EXCEPTION 'Removed item id does not belong to this quote' USING ERRCODE='22023'; END IF;

  IF auth.uid() IS NOT NULL THEN
    PERFORM public.fn_quote_assert_server_price(_items);
    PERFORM public.fn_quote_assert_personalization_price(_items);
  END IF;

  UPDATE public.quotes SET
    client_id=coalesce(nullif(_quote_patch->>'client_id',''),client_id::text)::uuid,
    contact_id=CASE WHEN _quote_patch ? 'contact_id' THEN nullif(_quote_patch->>'contact_id','')::uuid ELSE contact_id END,
    client_name=coalesce(nullif(_quote_patch->>'client_name',''),client_name),
    client_email=coalesce(_quote_patch->>'client_email',client_email),
    client_phone=coalesce(_quote_patch->>'client_phone',client_phone),
    client_company=coalesce(_quote_patch->>'client_company',client_company),
    client_cnpj=CASE WHEN _quote_patch ? 'client_cnpj'
                     THEN nullif(_quote_patch->>'client_cnpj','')
                     ELSE client_cnpj END,
    status=coalesce(_quote_patch->>'status',status),
    shipping_type=coalesce(_quote_patch->>'shipping_type',shipping_type),
    shipping_cost=coalesce((_quote_patch->>'shipping_cost')::numeric,shipping_cost),
    payment_method=coalesce(_quote_patch->>'payment_method',payment_method),
    payment_terms=coalesce(_quote_patch->>'payment_terms',payment_terms),
    delivery_time=CASE WHEN _quote_patch ? 'delivery_time' THEN nullif(_quote_patch->>'delivery_time','') ELSE delivery_time END,
    freight_plan=CASE WHEN _quote_patch ? 'freight_plan' THEN nullif(_quote_patch->>'freight_plan','')::jsonb ELSE freight_plan END,
    freight_mix_mode=CASE WHEN _quote_patch ? 'freight_mix_mode' THEN nullif(_quote_patch->>'freight_mix_mode','') ELSE freight_mix_mode END,
    show_freight_plan_to_client=CASE WHEN _quote_patch ? 'show_freight_plan_to_client' THEN coalesce((_quote_patch->>'show_freight_plan_to_client')::boolean,false) ELSE show_freight_plan_to_client END,
    notes=CASE WHEN _quote_patch ? 'notes' THEN _quote_patch->>'notes' ELSE notes END,
    internal_notes=CASE WHEN _quote_patch ? 'internal_notes' THEN _quote_patch->>'internal_notes' ELSE internal_notes END,
    discount_percent=coalesce((_quote_patch->>'discount_percent')::numeric,discount_percent),
    discount_amount=coalesce((_quote_patch->>'discount_amount')::numeric,discount_amount),
    subtotal=coalesce((_quote_patch->>'subtotal')::numeric,subtotal),
    total=coalesce((_quote_patch->>'total')::numeric,total),
    negotiation_markup_percent=coalesce((_quote_patch->>'negotiation_markup_percent')::numeric,negotiation_markup_percent),
    valid_until=CASE WHEN _quote_patch ? 'valid_until' THEN nullif(_quote_patch->>'valid_until','')::date ELSE valid_until END,
    estimated_delivery_days=CASE WHEN _quote_patch ? 'estimated_delivery_days' THEN nullif(_quote_patch->>'estimated_delivery_days','')::integer ELSE estimated_delivery_days END,
    updated_at=now()
  WHERE id=_quote_id RETURNING * INTO _updated_quote;

  FOR _item IN SELECT value FROM jsonb_array_elements(coalesce(_items,'[]'::jsonb)) LOOP
    IF jsonb_typeof(_item) <> 'object' THEN
      RAISE EXCEPTION 'Each quote item must be a JSON object' USING ERRCODE='22023';
    END IF;
    _existing := NULL;
    BEGIN _item_id := nullif(_item->>'id','')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'quote item id is invalid' USING ERRCODE='22023';
    END;
    IF _item_id IS NOT NULL THEN
      SELECT * INTO _existing FROM public.quote_items
      WHERE id=_item_id AND quote_id=_quote_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Item id does not belong to this quote' USING ERRCODE='22023'; END IF;
    ELSE
      SELECT count(*) INTO _matches FROM public.quote_items qi
      WHERE qi.quote_id=_quote_id
        AND qi.product_id::text IS NOT DISTINCT FROM nullif(_item->>'product_id','')
        AND qi.product_sku IS NOT DISTINCT FROM _item->>'product_sku'
        AND qi.color_name IS NOT DISTINCT FROM _item->>'color_name'
        AND qi.size_code IS NOT DISTINCT FROM nullif(_item->>'size_code','')
        AND qi.kit_group_id::text IS NOT DISTINCT FROM nullif(_item->>'kit_group_id','');
      IF _matches > 1 THEN
        RAISE EXCEPTION 'Ambiguous legacy item: send quote item id' USING ERRCODE='22023';
      ELSIF _matches=1 THEN
        SELECT * INTO _existing FROM public.quote_items qi
        WHERE qi.quote_id=_quote_id
          AND qi.product_id::text IS NOT DISTINCT FROM nullif(_item->>'product_id','')
          AND qi.product_sku IS NOT DISTINCT FROM _item->>'product_sku'
          AND qi.color_name IS NOT DISTINCT FROM _item->>'color_name'
          AND qi.size_code IS NOT DISTINCT FROM nullif(_item->>'size_code','')
          AND qi.kit_group_id::text IS NOT DISTINCT FROM nullif(_item->>'kit_group_id','') FOR UPDATE;
        _item_id := _existing.id;
      END IF;
    END IF;
    IF _item_id IS NOT NULL THEN
      IF _item_id=ANY(_seen_ids) THEN RAISE EXCEPTION 'Duplicate quote item identity' USING ERRCODE='22023'; END IF;
      IF _item_id=ANY(_removed_ids) THEN RAISE EXCEPTION 'Item cannot be retained and removed in the same request' USING ERRCODE='22023'; END IF;
      _seen_ids := array_append(_seen_ids,_item_id);
    END IF;

    _effective_product_id := CASE WHEN _item ? 'product_id' THEN nullif(_item->>'product_id','')::uuid ELSE _existing.product_id END;
    IF _existing.id IS NOT NULL AND _effective_product_id IS DISTINCT FROM _existing.product_id
       AND (NOT (_item ? 'product_variant_id') OR NOT (_item ? 'artwork_urls')) THEN
      RAISE EXCEPTION 'Changing product requires explicit variant and artwork payload' USING ERRCODE='22023';
    END IF;
    IF _item ? 'artwork_urls' THEN
      IF jsonb_typeof(_item->'artwork_urls') <> 'array' OR jsonb_array_length(_item->'artwork_urls') > 20
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'artwork_urls') e
           WHERE jsonb_typeof(e)<>'string' OR length(trim(both '"' from e::text))>2048 OR trim(both '"' from e::text) ~ '[[:space:]]') THEN
        RAISE EXCEPTION 'artwork_urls must contain at most 20 safe strings' USING ERRCODE='22023';
      END IF;
    END IF;
    IF _item ? 'mockup_urls' THEN
      IF jsonb_typeof(_item->'mockup_urls') <> 'array' OR jsonb_array_length(_item->'mockup_urls') > 20
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'mockup_urls') e
           WHERE jsonb_typeof(e)<>'string' OR length(trim(both '"' from e::text))>2048 OR trim(both '"' from e::text) ~ '[[:space:]]') THEN
        RAISE EXCEPTION 'mockup_urls must contain at most 20 safe strings' USING ERRCODE='22023';
      END IF;
    END IF;
    IF _item ? 'personalizations' THEN
      IF jsonb_typeof(_item->'personalizations') <> 'array' THEN RAISE EXCEPTION 'personalizations must be a JSON array' USING ERRCODE='22023'; END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'personalizations') p WHERE jsonb_typeof(p)<>'object') THEN
        RAISE EXCEPTION 'Each personalization must be a JSON object' USING ERRCODE='22023';
      END IF;
    END IF;

    _variant_id := CASE WHEN _item ? 'product_variant_id' THEN nullif(_item->>'product_variant_id','')::uuid ELSE _existing.product_variant_id END;
    _selection_valid := false;
    IF _variant_id IS NOT NULL THEN
      IF _existing.id IS NULL OR _variant_id IS DISTINCT FROM _existing.product_variant_id OR _effective_product_id IS DISTINCT FROM _existing.product_id THEN
        SELECT true INTO _selection_valid FROM public.product_variants v JOIN public.products p ON p.id=v.product_id
        WHERE v.id=_variant_id AND v.product_id=_effective_product_id AND v.is_active
          AND p.is_active AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL;
      ELSE
        SELECT true INTO _selection_valid FROM public.product_variants v WHERE v.id=_variant_id AND v.product_id=_effective_product_id;
      END IF;
      IF NOT coalesce(_selection_valid,false) THEN RAISE EXCEPTION 'Selected variant is inactive or does not belong to an active quoted product' USING ERRCODE='23503'; END IF;
    ELSIF _effective_product_id IS NOT NULL AND (_existing.id IS NULL OR _effective_product_id IS DISTINCT FROM _existing.product_id) THEN
      SELECT true INTO _selection_valid FROM public.products p WHERE p.id=_effective_product_id
        AND p.is_active AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL;
      IF NOT coalesce(_selection_valid,false) THEN RAISE EXCEPTION 'Selected product is inactive or deleted' USING ERRCODE='23503'; END IF;
    END IF;

    IF _existing.id IS NULL THEN
      INSERT INTO public.quote_items (
        quote_id,product_id,product_name,product_description,product_sku,product_image_url,
        has_personalization,personalization_config,personalization_cost,mockup_urls,artwork_urls,
        quantity,unit_price,discount_percentage,discount_amount,subtotal,color_name,color_hex,
        size_code,gender,sort_order,notes,kit_group_id,kit_name,price_confirmed_at,price_updated_at,
        price_freshness_threshold_days,bitrix_product_id,selected_packaging_id,
        selected_packaging_name,selected_packaging_unit_cost,product_variant_id,
        engraving_source,engraving_technique_group,engraving_reason,engraving_reason_text
      ) VALUES (
        _quote_id,_effective_product_id,_item->>'product_name',_item->>'product_description',
        _item->>'product_sku',_item->>'product_image_url',coalesce((_item->>'has_personalization')::boolean,false),
        _item->'personalization_config',coalesce((_item->>'personalization_cost')::numeric,0),
        coalesce(_item->'mockup_urls','[]'::jsonb),coalesce(_item->'artwork_urls','[]'::jsonb),
        coalesce((_item->>'quantity')::integer,0),coalesce((_item->>'unit_price')::numeric,0),
        coalesce((_item->>'discount_percentage')::numeric,0),coalesce((_item->>'discount_amount')::numeric,0),
        coalesce((_item->>'subtotal')::numeric,0),_item->>'color_name',_item->>'color_hex',
        nullif(_item->>'size_code',''),nullif(_item->>'gender',''),coalesce((_item->>'sort_order')::integer,0),
        _item->>'notes',nullif(_item->>'kit_group_id','')::uuid,nullif(_item->>'kit_name',''),
        nullif(_item->>'price_confirmed_at','')::timestamptz,nullif(_item->>'price_updated_at','')::timestamptz,
        coalesce(nullif(_item->>'price_freshness_threshold_days','')::integer,60),nullif(_item->>'bitrix_product_id',''),
        nullif(_item->>'selected_packaging_id','')::uuid,_item->>'selected_packaging_name',
        nullif(_item->>'selected_packaging_unit_cost','')::numeric,_variant_id,
        nullif(_item->>'engraving_source',''),nullif(_item->>'engraving_technique_group',''),
        nullif(_item->>'engraving_reason',''),nullif(_item->>'engraving_reason_text','')
      ) RETURNING id INTO _item_id;
      _seen_ids := array_append(_seen_ids,_item_id);
    ELSE
      UPDATE public.quote_items SET
        product_id=_effective_product_id,
        product_name=CASE WHEN _item ? 'product_name' THEN _item->>'product_name' ELSE product_name END,
        product_description=CASE WHEN _item ? 'product_description' THEN _item->>'product_description' ELSE product_description END,
        product_sku=CASE WHEN _item ? 'product_sku' THEN _item->>'product_sku' ELSE product_sku END,
        product_image_url=CASE WHEN _item ? 'product_image_url' THEN _item->>'product_image_url' ELSE product_image_url END,
        has_personalization=CASE WHEN _item ? 'has_personalization' THEN (_item->>'has_personalization')::boolean ELSE has_personalization END,
        personalization_config=CASE WHEN _item ? 'personalization_config' THEN _item->'personalization_config' ELSE personalization_config END,
        personalization_cost=CASE WHEN _item ? 'personalization_cost' THEN (_item->>'personalization_cost')::numeric ELSE personalization_cost END,
        mockup_urls=CASE WHEN _item ? 'mockup_urls' THEN _item->'mockup_urls' ELSE mockup_urls END,
        artwork_urls=CASE WHEN _item ? 'artwork_urls' THEN _item->'artwork_urls' ELSE artwork_urls END,
        quantity=CASE WHEN _item ? 'quantity' THEN (_item->>'quantity')::integer ELSE quantity END,
        unit_price=CASE WHEN _item ? 'unit_price' THEN (_item->>'unit_price')::numeric ELSE unit_price END,
        discount_percentage=CASE WHEN _item ? 'discount_percentage' THEN (_item->>'discount_percentage')::numeric ELSE discount_percentage END,
        discount_amount=CASE WHEN _item ? 'discount_amount' THEN (_item->>'discount_amount')::numeric ELSE discount_amount END,
        color_name=CASE WHEN _item ? 'color_name' THEN _item->>'color_name' ELSE color_name END,
        color_hex=CASE WHEN _item ? 'color_hex' THEN _item->>'color_hex' ELSE color_hex END,
        size_code=CASE WHEN _item ? 'size_code' THEN nullif(_item->>'size_code','') ELSE size_code END,
        gender=CASE WHEN _item ? 'gender' THEN nullif(_item->>'gender','') ELSE gender END,
        sort_order=CASE WHEN _item ? 'sort_order' THEN (_item->>'sort_order')::integer ELSE sort_order END,
        notes=CASE WHEN _item ? 'notes' THEN _item->>'notes' ELSE notes END,
        kit_group_id=CASE WHEN _item ? 'kit_group_id' THEN nullif(_item->>'kit_group_id','')::uuid ELSE kit_group_id END,
        kit_name=CASE WHEN _item ? 'kit_name' THEN nullif(_item->>'kit_name','') ELSE kit_name END,
        price_confirmed_at=CASE WHEN _item ? 'price_confirmed_at' THEN nullif(_item->>'price_confirmed_at','')::timestamptz ELSE price_confirmed_at END,
        price_updated_at=CASE WHEN _item ? 'price_updated_at' THEN nullif(_item->>'price_updated_at','')::timestamptz ELSE price_updated_at END,
        price_freshness_threshold_days=CASE WHEN _item ? 'price_freshness_threshold_days' THEN nullif(_item->>'price_freshness_threshold_days','')::integer ELSE price_freshness_threshold_days END,
        bitrix_product_id=CASE WHEN _item ? 'bitrix_product_id' THEN nullif(_item->>'bitrix_product_id','') ELSE bitrix_product_id END,
        selected_packaging_id=CASE WHEN _item ? 'selected_packaging_id' THEN nullif(_item->>'selected_packaging_id','')::uuid ELSE selected_packaging_id END,
        selected_packaging_name=CASE WHEN _item ? 'selected_packaging_name' THEN _item->>'selected_packaging_name' ELSE selected_packaging_name END,
        selected_packaging_unit_cost=CASE WHEN _item ? 'selected_packaging_unit_cost' THEN nullif(_item->>'selected_packaging_unit_cost','')::numeric ELSE selected_packaging_unit_cost END,
        engraving_source=CASE WHEN _item ? 'engraving_source' THEN nullif(_item->>'engraving_source','') ELSE engraving_source END,
        engraving_technique_group=CASE WHEN _item ? 'engraving_technique_group' THEN nullif(_item->>'engraving_technique_group','') ELSE engraving_technique_group END,
        engraving_reason=CASE WHEN _item ? 'engraving_reason' THEN nullif(_item->>'engraving_reason','') ELSE engraving_reason END,
        engraving_reason_text=CASE WHEN _item ? 'engraving_reason_text' THEN nullif(_item->>'engraving_reason_text','') ELSE engraving_reason_text END,
        product_variant_id=_variant_id,updated_at=now()
      WHERE id=_item_id AND quote_id=_quote_id;
    END IF;

    IF _item ? 'personalizations' THEN
      DELETE FROM public.quote_item_personalizations WHERE quote_item_id=_item_id;
      FOR _pers IN SELECT value FROM jsonb_array_elements(_item->'personalizations') LOOP
        INSERT INTO public.quote_item_personalizations (
          quote_item_id,technique_id,technique_name,location_code,location_name,
          personalized_quantity,colors_count,positions_count,area_cm2,width_cm,height_cm,
          setup_cost,unit_cost,total_cost,notes,supplier_engraved
        ) VALUES (
          _item_id,nullif(_pers->>'technique_id','')::uuid,_pers->>'technique_name',
          _pers->>'location_code',_pers->>'location_name',nullif(_pers->>'personalized_quantity','')::integer,
          coalesce((_pers->>'colors_count')::integer,1),coalesce((_pers->>'positions_count')::integer,1),
          nullif(_pers->>'area_cm2','')::numeric,nullif(_pers->>'width_cm','')::numeric,
          nullif(_pers->>'height_cm','')::numeric,coalesce((_pers->>'setup_cost')::numeric,0),
          coalesce((_pers->>'unit_cost')::numeric,0),coalesce((_pers->>'total_cost')::numeric,0),_pers->>'notes',
          coalesce((_pers->>'supplier_engraved')::boolean,false)
        );
      END LOOP;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.quote_items qi WHERE qi.quote_id=_quote_id
      AND NOT (qi.id=ANY(_seen_ids)) AND NOT (qi.id=ANY(_removed_ids))
  ) THEN RAISE EXCEPTION 'Every omitted persisted item must be listed in _removed_item_ids' USING ERRCODE='22023'; END IF;
  DELETE FROM public.quote_items qi WHERE qi.quote_id=_quote_id AND qi.id=ANY(_removed_ids);

  SELECT * INTO _updated_quote FROM public.quotes WHERE id=_quote_id;
  IF _updated_quote.version=_current_version THEN
    UPDATE public.quotes SET version=_current_version+1,updated_at=now()
    WHERE id=_quote_id AND version=_current_version RETURNING * INTO _updated_quote;
    IF NOT FOUND THEN RAISE EXCEPTION 'Outra pessoa mudou os itens deste orçamento. Abra de novo para ver a versão atual.' USING ERRCODE='PT409'; END IF;
  END IF;
  IF _updated_quote.version <> _current_version+1 THEN
    RAISE EXCEPTION 'Version must advance exactly once per transaction' USING ERRCODE='PT409';
  END IF;

  _actor_id := coalesce(auth.uid(),_updated_quote.seller_id);
  IF _actor_id IS NOT NULL THEN
    IF _prev_status IS DISTINCT FROM _updated_quote.status THEN
      _action := 'status_changed';
      _desc := format('Status alterado de "%s" para "%s" no %s',_prev_status,_updated_quote.status,_updated_quote.quote_number);
    ELSE
      _action := 'updated';
      _desc := format('Orçamento %s editado (total: R$ %s)',_updated_quote.quote_number,_updated_quote.total);
    END IF;
    INSERT INTO public.quote_history (quote_id,user_id,action,description,metadata)
    VALUES (_quote_id,_actor_id,_action,_desc,jsonb_build_object(
      'prev_status',_prev_status,'new_status',_updated_quote.status,'prev_total',_prev_total,
      'new_total',_updated_quote.total,'markup',_updated_quote.negotiation_markup_percent,
      'n_items',(SELECT count(*) FROM public.quote_items WHERE quote_id=_quote_id),
      'removed_item_ids',to_jsonb(_removed_ids),'optimistic_lock_used',(_expected_version IS NOT NULL)
    ));
  END IF;
  RETURN _updated_quote;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quote_assert_server_price(_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _item jsonb;
  _product_id uuid;
  _server_price numeric;
  _active boolean;
  _deleted boolean;
  _payload_unit numeric;
  _extra numeric;
BEGIN
  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    _product_id := nullif(_item->>'product_id', '')::uuid;

    -- Linha manual/texto livre (sem produto do catálogo): nada a conferir.
    IF _product_id IS NULL THEN
      CONTINUE;
    END IF;

    SELECT p.sale_price, p.is_active, p.is_deleted
    INTO _server_price, _active, _deleted
    FROM public.products p
    WHERE p.id = _product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto "%" não existe mais no catálogo; revise o orçamento antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _active IS NOT TRUE OR _deleted IS TRUE THEN
      RAISE EXCEPTION 'Produto "%" não está mais ativo no catálogo; revise o orçamento antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _server_price IS NULL THEN
      RAISE EXCEPTION 'Produto "%" está sem preço de venda no catálogo; revise o orçamento antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    -- Gravacao do fornecedor: o preco parte do custo com gravacao. Item ja gravado e sem mudanca fica com o que valia.
    IF _item->>'engraving_source' = 'fornecedor' THEN
      SELECT i.engraving_sale_unit_extra INTO _extra
      FROM public.quote_items i
      WHERE i.id::text = _item->>'id' AND i.engraving_source = 'fornecedor' AND i.product_id = _product_id
        AND i.quantity = (_item->>'quantity')::integer
        AND i.engraving_technique_group IS NOT DISTINCT FROM nullif(_item->>'engraving_technique_group', '');
      _server_price := CASE WHEN FOUND THEN _server_price + _extra ELSE public.fn_preco_venda_do_item(
        _product_id, 'fornecedor', nullif(_item->>'engraving_technique_group', ''), (_item->>'quantity')::integer) END;
    END IF;

    _payload_unit := coalesce((_item->>'unit_price')::numeric, 0);

    IF round(_payload_unit * 100) <> round(_server_price * 100) THEN
      RAISE EXCEPTION 'O preço de "%" mudou no catálogo (enviado %, atual %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
        coalesce(_item->>'product_name', _product_id::text), _payload_unit, _server_price
        USING ERRCODE = '23514';
    END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quote_items_catalog_price()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'UPDATE'
     and new.product_id is not distinct from old.product_id
     and new.unit_price is not distinct from old.unit_price then
    return new;
  end if;
  -- item digitado a mao, sem produto do catalogo: preco livre, como hoje na tela
  if new.product_id is null then
    return new;
  end if;
  if auth.uid() is null or public.is_supervisor_or_above(auth.uid()) then
    return new;
  end if;
  perform public.fn_quote_assert_server_price(jsonb_build_array(jsonb_build_object(
    'id', new.id, 'product_id', new.product_id, 'product_name', new.product_name, 'unit_price', new.unit_price,
    'quantity', new.quantity, 'engraving_source', new.engraving_source,
    'engraving_technique_group', new.engraving_technique_group)));
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_non_admin_quote_item_price_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
BEGIN
  -- INSERTs e mudanças sem auth context (service_role / jobs) passam direto.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  -- Se unit_price não mudou, nada a validar.
  IF NEW.unit_price IS NOT DISTINCT FROM OLD.unit_price THEN
    RETURN NEW;
  END IF;

  -- Entrou, saiu ou mudou a gravacao do fornecedor: vale o preco que o servidor calcula.
  IF NEW.product_id IS NOT NULL AND 'fornecedor' IN (OLD.engraving_source, NEW.engraving_source)
     AND NEW.unit_price = public.fn_preco_venda_do_item(
       NEW.product_id, NEW.engraving_source, NEW.engraving_technique_group, NEW.quantity) THEN
    RETURN NEW;
  END IF;

  -- Verifica privilégio (admin OU supervisor OU can_view_all_sales).
  BEGIN
    v_is_admin := public.has_role(v_uid, 'admin'::app_role)
               OR public.has_role(v_uid, 'supervisor'::app_role)
               OR public.can_view_all_sales();
  EXCEPTION WHEN OTHERS THEN
    v_is_admin := false;
  END;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Preço unitário (unit_price) não pode ser alterado por este usuário. O preço vem do catálogo e é somente leitura.'
      USING ERRCODE = '42501', HINT = 'Solicite a um administrador para ajustar o preço, se necessário.';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quote_motivos_de_aprovacao(p_quote_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  v_regras public.quote_commercial_rules%rowtype;
  v_motivos text[] := '{}';
  v_codigo text;
  v_area uuid;
  v_preco jsonb;
  r record;
begin
  select * into v_regras from public.quote_commercial_rules limit 1;
  select v_motivos || coalesce(array_agg(case when i.product_id is null then 'item_manual' else 'item_diferente_do_catalogo' end), '{}')
    into v_motivos
    from public.fn_quote_itens_fora_do_catalogo(p_quote_id) x
    join public.quote_items i on i.id = x.item_id
   where case when i.product_id is null then v_regras.manual_item_mode else v_regras.catalog_name_mode end = 'pede_aprovacao';
  for r in
    select i.product_id, i.quantity, p.technique_id, p.technique_name, p.notes, p.location_code, p.colors_count,
           p.width_cm, p.height_cm, round(coalesce(p.total_cost, 0), 2) as total,
           i.engraving_source = 'fornecedor' and p.supplier_engraved and public.fn_gravacao_inclusa(
             i.engraving_terms, i.product_id, p.technique_id, p.technique_name, p.notes,
             sum(greatest(coalesce(p.positions_count, 1), 1)) over (
               partition by i.id, p.supplier_engraved order by p.created_at, p.id),
             p.colors_count, p.width_cm, p.height_cm) as do_fornecedor
      from public.quote_items i
      join public.quote_item_personalizations p on p.quote_item_id = i.id
     where i.quote_id = p_quote_id
       and (p.supplier_engraved or (v_regras.engraving_price_mode = 'pede_aprovacao' and i.product_id is not null))
  loop
    -- o fornecedor entrega gravado, dentro da regra: nao ha o que aprovar. Marcada como dele e fora da regra, nunca sai de
    -- graca sem aprovacao, com a chave de preco ligada ou nao.
    continue when coalesce(r.do_fornecedor, false);
    if r.total <= 0 then
      v_motivos := v_motivos || 'gravacao_sem_custo'::text;
      continue;
    end if;
    continue when v_regras.engraving_price_mode is distinct from 'pede_aprovacao' or r.product_id is null;
    select a.id into v_area from public.print_area_techniques a
     where a.id = r.technique_id and a.product_id = r.product_id and a.is_active;
    if v_area is null then
      -- sem a area: o codigo da tabela na observacao ou o nome da tecnica, como na conferencia da tela
      select t.codigo_tabela into v_codigo from public.tabela_preco_gravacao_oficial t
       where t.codigo_tabela <> '' and (coalesce(r.notes, '') like '%' || t.codigo_tabela || '%' or t.nome = r.technique_name)
       order by (coalesce(r.notes, '') like '%' || t.codigo_tabela || '%') desc, length(t.codigo_tabela) desc, t.codigo_tabela
       limit 1;
      select a.id into v_area
        from public.print_area_techniques a
        join public.tabela_preco_gravacao_oficial t on t.id = a.tabela_preco_id
       where a.product_id = r.product_id and a.is_active and t.codigo_tabela = v_codigo
       order by (a.location_code is not distinct from nullif(r.location_code, '')) desc, a.location_order, a.id
       limit 1;
    end if;
    -- produto sem area cadastrada: a tela avisa e o vendedor segue, desde que cobre ao menos o piso da tabela
    if v_area is null and not exists (
      select 1 from public.print_area_techniques a where a.product_id = r.product_id and a.is_active) then
      if r.total < round(public.fn_menor_preco_de_gravacao(r.technique_name, r.notes) * r.quantity, 2) then
        v_motivos := v_motivos || 'gravacao_abaixo_da_tabela'::text;
      end if;
      continue;
    end if;
    -- a area e de uma tecnica e o nome escrito e o de outra da tabela
    if exists (
      select 1 from public.print_area_techniques a
        join public.tabela_preco_gravacao_oficial t on t.id = a.tabela_preco_id
        join public.tabela_preco_gravacao_oficial o on o.id <> t.id
         and public.fn_texto_sem_enfeite(o.nome) = public.fn_texto_sem_enfeite(r.technique_name)
       where a.id = v_area and public.fn_texto_sem_enfeite(t.nome) <> public.fn_texto_sem_enfeite(r.technique_name)) then
      v_motivos := v_motivos || 'gravacao_fora_da_tabela'::text;
      continue;
    end if;
    v_preco := case when v_area is not null then
      public.fn_get_customization_price(v_area, r.quantity, coalesce(r.colors_count, 1), r.width_cm, r.height_cm) end;
    if v_preco is null or (v_preco ->> 'success')::boolean is not true
       or round((v_preco ->> 'total_cobrado')::numeric, 2) <> r.total then
      v_motivos := v_motivos || 'gravacao_fora_da_tabela'::text;
    end if;
  end loop;
  return (select coalesce(array_agg(distinct m order by m), '{}') from unnest(v_motivos) m);
end;
$function$;

CREATE OR REPLACE FUNCTION public.compute_quote_snapshot_hash(_quote_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  -- json inteiro: texto digitado num campo nao se passa por outro campo
  SELECT encode(extensions.digest(jsonb_build_object(
    'orcamento', (SELECT jsonb_build_array(q.client_id, q.client_name,
                         coalesce(q.subtotal, 0), coalesce(q.discount_percent, 0), coalesce(q.discount_amount, 0),
                         coalesce(q.negotiation_markup_percent, 0), coalesce(q.total, 0))
                    FROM public.quotes q WHERE q.id = _quote_id),
    'itens', (SELECT jsonb_agg(x.j ORDER BY x.j::text) FROM (
                SELECT jsonb_build_array(qi.product_id, qi.product_variant_id, qi.product_name, coalesce(qi.product_sku, ''),
                         qi.quantity, qi.unit_price, coalesce(qi.subtotal, 0), qi.engraving_source, qi.engraving_technique_group,
                         (SELECT jsonb_agg(g.j ORDER BY g.j::text) FROM (
                            SELECT jsonb_build_array(p.technique_id, coalesce(p.technique_name, ''), p.colors_count, p.positions_count,
                                     p.width_cm, p.height_cm, p.personalized_quantity, coalesce(p.total_cost, 0), p.supplier_engraved) AS j
                              FROM public.quote_item_personalizations p WHERE p.quote_item_id = qi.id) g)) AS j
                  FROM public.quote_items qi WHERE qi.quote_id = _quote_id) x)
  )::text, 'sha1'), 'hex');
$function$;

CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_quote       RECORD;
  v_order_id    UUID;
  v_order_number TEXT;
  v_item        RECORD;
  v_new_item_id UUID;
  v_actor_id    UUID;
BEGIN
  -- ── 0. Auth check explícito (além do RLS implícito via SELECT abaixo) ────
  -- Em contexto service_role (automações internas) a checagem é dispensada.
  IF current_setting('request.jwt.claim.role', true) <> 'service_role' AND auth.uid() IS NOT NULL THEN
    IF auth.uid() <> p_seller_id AND NOT public.is_coord_or_above(auth.uid()) THEN
      RAISE EXCEPTION
        'Sem permissão: apenas o vendedor responsável ou um coordenador pode converter este orçamento'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- ── 1. Carrega o orçamento (RLS aplicado — SECURITY INVOKER) ─────────────
  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado'; END IF;
  IF v_quote.status != 'approved' THEN
    RAISE EXCEPTION 'Apenas orçamentos aprovados podem ser convertidos';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orders WHERE quote_id = p_quote_id) THEN
    RAISE EXCEPTION 'Este orçamento já foi convertido em pedido';
  END IF;

  -- ── 2. Cria o pedido ──────────────────────────────────────────────────────
  INSERT INTO public.orders (
    seller_id, organization_id, quote_id, client_id, client_name, client_email,
    client_phone, client_company, subtotal, discount_amount, shipping_cost,
    shipping_type, total, payment_terms, delivery_time, notes, internal_notes,
    status, fulfillment_status
  ) VALUES (
    p_seller_id,
    COALESCE(p_organization_id, v_quote.organization_id),
    p_quote_id,
    v_quote.client_id, v_quote.client_name, v_quote.client_email,
    v_quote.client_phone, v_quote.client_company,
    v_quote.subtotal, v_quote.discount_amount, v_quote.shipping_cost,
    v_quote.shipping_type, v_quote.total, v_quote.payment_terms,
    v_quote.delivery_time, v_quote.notes, v_quote.internal_notes,
    'confirmed', 'pending'
  ) RETURNING id, order_number INTO v_order_id, v_order_number;

  -- ── 3. Copia itens ────────────────────────────────────────────────────────
  FOR v_item IN SELECT * FROM public.quote_items WHERE quote_id = p_quote_id LOOP
    INSERT INTO public.order_items (
      order_id, quote_item_id, product_id, product_sku, product_name,
      product_image_url, quantity, unit_price, subtotal,
      discount_amount, personalization_cost, engraving_source, engraving_included_text
    ) VALUES (
      v_order_id, v_item.id, v_item.product_id, v_item.product_sku, v_item.product_name,
      v_item.product_image_url, v_item.quantity, v_item.unit_price, v_item.subtotal,
      COALESCE(v_item.discount_amount, 0), COALESCE(v_item.personalization_cost, 0),
      v_item.engraving_source, v_item.engraving_included_text
    ) RETURNING id INTO v_new_item_id;
  END LOOP;

  -- ── 4. Atualiza status do orçamento ───────────────────────────────────────
  UPDATE public.quotes
  SET    status = 'converted',
         converted_to_order_id = v_order_id,
         converted_at = now()
  WHERE  id = p_quote_id;

  -- ── 5. Audit trail ────────────────────────────────────────────────────────
  v_actor_id := COALESCE(auth.uid(), p_seller_id);
  IF v_actor_id IS NOT NULL THEN
    INSERT INTO public.quote_history (quote_id, user_id, action, description, metadata)
    VALUES (
      p_quote_id,
      v_actor_id,
      'converted',
      format('Orçamento %s convertido em pedido %s',
             v_quote.quote_number, v_order_number),
      jsonb_build_object(
        'order_id',     v_order_id,
        'order_number', v_order_number,
        'total',        v_quote.total,
        'n_items',      (SELECT count(*) FROM public.order_items WHERE order_id = v_order_id)
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'id',           v_order_id,
    'order_number', v_order_number,
    'status',       'confirmed',
    'total',        v_quote.total
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _item jsonb;
  _product_id uuid;
  _quantity integer;
  _line_subtotal numeric(14,2);
  _lines_total numeric(14,2) := 0;
  _server_price numeric;
  _active boolean;
  _deleted boolean;
  _payload_unit numeric;
  _payload_subtotal numeric;
  _client_total numeric;
  _server_total numeric;
  _personalization numeric(14,2);
  _pers jsonb;
  _pers_count integer;
  _technique_id uuid;
  _pers_qty integer;
  _colors integer;
  _width numeric;
  _height numeric;
  _price jsonb;
  _server_pers_total numeric;
  _payload_pers_total numeric;
  _payload_pers_unit numeric;
  _payload_setup numeric;
  _terms jsonb;
  _posicoes bigint;
BEGIN
  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    _product_id := nullif(_item->>'product_id', '')::uuid;
    _quantity := coalesce((_item->>'quantity')::integer, 0);

    IF _product_id IS NULL THEN
      RAISE EXCEPTION 'Item "%" não informa produto do catálogo; o preço não pode ser validado.',
        coalesce(_item->>'product_name', '(sem nome)')
        USING ERRCODE = '23514';
    END IF;

    IF _quantity <= 0 THEN
      RAISE EXCEPTION 'Item "%" tem quantidade inválida (%); o preço não pode ser validado.',
        coalesce(_item->>'product_name', _product_id::text), _quantity
        USING ERRCODE = '23514';
    END IF;

    SELECT p.sale_price, p.is_active, p.is_deleted
    INTO _server_price, _active, _deleted
    FROM public.products p
    WHERE p.id = _product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto % não existe mais no catálogo; revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _active IS NOT TRUE OR _deleted IS TRUE THEN
      RAISE EXCEPTION 'Produto "%" não está mais ativo no catálogo; revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _server_price IS NULL THEN
      RAISE EXCEPTION 'Produto "%" está sem preço de venda no catálogo; revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    -- Gravacao do fornecedor: o preco parte do custo com gravacao, como no orcamento comum.
    _terms := NULL;
    _posicoes := 0;
    IF _item->>'engraving_source' = 'fornecedor' THEN
      _server_price := public.fn_preco_venda_do_item(
        _product_id, 'fornecedor', nullif(_item->>'engraving_technique_group', ''), _quantity);
      _terms := public.fn_gravacao_condicoes(_product_id, NULL, _quantity, public.fn_gravacao_do_item(
        _product_id, NULL, nullif(_item->>'engraving_technique_group', ''), _quantity));
    END IF;

    _payload_unit := coalesce((_item->>'unit_price')::numeric, 0);
    _payload_subtotal := coalesce((_item->>'subtotal')::numeric, 0);
    _line_subtotal := round(_server_price * _quantity, 2);

    IF round(_payload_unit * 100) <> round(_server_price * 100) THEN
      RAISE EXCEPTION 'O preço de "%" mudou no catálogo (enviado %, atual %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
        coalesce(_item->>'product_name', _product_id::text), _payload_unit, _server_price
        USING ERRCODE = '23514';
    END IF;

    IF round(_payload_subtotal * 100) <> round(_line_subtotal * 100) THEN
      RAISE EXCEPTION 'O subtotal de "%" não confere com o catálogo (enviado %, esperado %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
        coalesce(_item->>'product_name', _product_id::text), _payload_subtotal, _line_subtotal
        USING ERRCODE = '23514';
    END IF;

    -- Personalização: recalculada no servidor, nunca aceita do navegador.
    _personalization := round(coalesce((_item->>'personalization_cost')::numeric, 0), 2);
    _pers := _item->'personalizations';

    IF _personalization < 0 THEN
      RAISE EXCEPTION 'Item "%" tem custo de personalização negativo (%); revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text), _personalization
        USING ERRCODE = '23514';
    END IF;

    IF _personalization > 0 OR (_pers IS NOT NULL AND jsonb_typeof(_pers) = 'array' AND jsonb_array_length(_pers) > 0) THEN
      _pers_count := CASE
        WHEN _pers IS NULL OR jsonb_typeof(_pers) <> 'array' THEN 0
        ELSE jsonb_array_length(_pers)
      END;

      IF _pers_count = 0 THEN
        RAISE EXCEPTION 'Item "%" cobra personalização (%) mas não informa a técnica aplicada; o preço não pode ser validado.',
          coalesce(_item->>'product_name', _product_id::text), _personalization
          USING ERRCODE = '23514';
      END IF;

      -- O writer grava uma linha por elemento de personalizations; o custo do item é a
      -- soma de total_cost de todas elas.
      _payload_pers_total := 0;
      _server_pers_total := 0;
      FOR _pers IN SELECT value FROM jsonb_array_elements(_pers) LOOP
        _technique_id := nullif(_pers->>'technique_id', '')::uuid;

        IF _technique_id IS NULL THEN
          RAISE EXCEPTION 'Item "%" cobra personalização mas não informa a técnica aplicada; o preço não pode ser validado.',
            coalesce(_item->>'product_name', _product_id::text)
            USING ERRCODE = '23514';
        END IF;

        _pers_qty := coalesce((_pers->>'personalized_quantity')::integer, 0);
        _colors := greatest(coalesce((_pers->>'colors_count')::integer, 1), 1);
        _width := nullif(_pers->>'width_cm', '')::numeric;
        _height := nullif(_pers->>'height_cm', '')::numeric;

        -- Ja vem gravada do fornecedor: nada a cobrar aqui, desde que caiba no que ele inclui.
        IF coalesce((_pers->>'supplier_engraved')::boolean, false) THEN
          _posicoes := _posicoes + greatest(coalesce((_pers->>'positions_count')::integer, 1), 1);
          IF NOT public.fn_gravacao_inclusa(_terms, _product_id, _technique_id, _pers->>'technique_name', _pers->>'notes',
                                            _posicoes, (_pers->>'colors_count')::integer, _width, _height)
             OR coalesce((_pers->>'total_cost')::numeric, 0) <> 0 OR coalesce((_pers->>'unit_cost')::numeric, 0) <> 0
             OR coalesce((_pers->>'setup_cost')::numeric, 0) <> 0 THEN
            RAISE EXCEPTION 'A gravação de "%" não cabe no que o fornecedor inclui. Recalcule o kit antes de criar o orçamento.',
              coalesce(_item->>'product_name', _product_id::text)
              USING ERRCODE = '23514', HINT = 'gravacao_fornecedor';
          END IF;
          CONTINUE;
        END IF;

        -- 6o argumento de fn_get_customization_price e p_num_pontos: contagem de
        -- PONTOS DE BORDADO (baseline 20261210160000_baseline_schema.sql:27631;
        -- src/lib/external-db/rpc-native.ts:36 "stitch count (embroidery),
        -- default 0"), nao numero de posicoes. Passar positions_count ali fazia
        -- o servidor precificar com 1 ponto de bordado enquanto a tela
        -- precificava com 0 — src/hooks/simulation/useCustomizationPrice.ts:44-55
        -- monta o payload com p_area_id, p_quantidade, p_num_cores e, so quando
        -- > 0, p_largura_cm/p_altura_cm; nunca manda p_num_pontos. O payload do
        -- kit tambem nao carrega contagem de pontos (positions_count vale 1 por
        -- padrao: src/hooks/quotes/quoteHelpers.ts:312). Omitir o argumento usa
        -- o default 0 e faz servidor e tela calcularem o mesmo preco.
        _price := public.fn_get_customization_price(
          _technique_id,
          _pers_qty,
          _colors,
          _width,
          _height
        );

        IF coalesce((_price->>'success')::boolean, false) IS NOT TRUE THEN
          RAISE EXCEPTION 'Não foi possível precificar a personalização de "%": %.',
            coalesce(_item->>'product_name', _product_id::text),
            coalesce(_price->>'error', 'técnica não encontrada ou dimensões fora do limite')
            USING ERRCODE = '23514';
        END IF;

        _server_pers_total := _server_pers_total + round(coalesce((_price->>'total_cobrado')::numeric, 0), 2);
        _payload_pers_unit := round(coalesce((_pers->>'unit_cost')::numeric, 0), 4);
        _payload_setup := round(coalesce((_pers->>'setup_cost')::numeric, 0), 2);

        IF round(_payload_pers_unit * 10000) <> round(coalesce((_price->>'preco_unitario')::numeric, 0) * 10000) THEN
          RAISE EXCEPTION 'O preço unitário da personalização de "%" não confere (enviado %, calculado %). Recalcule o kit antes de criar o orçamento.',
            coalesce(_item->>'product_name', _product_id::text), _payload_pers_unit,
            coalesce((_price->>'preco_unitario')::numeric, 0)
            USING ERRCODE = '23514';
        END IF;

        IF round(_payload_setup * 100) <> round(coalesce((_price->>'setup_total')::numeric, 0) * 100) THEN
          RAISE EXCEPTION 'O custo de setup da personalização de "%" não confere (enviado %, calculado %). Recalcule o kit antes de criar o orçamento.',
            coalesce(_item->>'product_name', _product_id::text), _payload_setup,
            coalesce((_price->>'setup_total')::numeric, 0)
            USING ERRCODE = '23514';
        END IF;

        _payload_pers_total := _payload_pers_total + round(coalesce((_pers->>'total_cost')::numeric, 0), 2);
      END LOOP;

      IF round(_payload_pers_total * 100) <> round(_server_pers_total * 100) THEN
        RAISE EXCEPTION 'O total da personalização de "%" não confere (enviado %, calculado %). Recalcule o kit antes de criar o orçamento.',
          coalesce(_item->>'product_name', _product_id::text), _payload_pers_total, _server_pers_total
          USING ERRCODE = '23514';
      END IF;

      IF round(_personalization * 100) <> round(_payload_pers_total * 100) THEN
        RAISE EXCEPTION 'O custo de personalização de "%" não confere com as técnicas informadas (enviado %, soma das técnicas %).',
          coalesce(_item->>'product_name', _product_id::text), _personalization, _payload_pers_total
          USING ERRCODE = '23514';
      END IF;
    END IF;

    _lines_total := _lines_total
                  + _line_subtotal
                  + _personalization;
  END LOOP;

  _client_total := coalesce((_quote->>'total')::numeric, 0);
  _server_total := round(
    _lines_total
    - coalesce((_quote->>'discount_amount')::numeric, 0)
    + coalesce((_quote->>'shipping_cost')::numeric, 0),
    2
  );

  IF round(_client_total * 100) <> round(_server_total * 100) THEN
    RAISE EXCEPTION 'O total do orçamento não confere com o catálogo (enviado %, calculado %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
      _client_total, _server_total
      USING ERRCODE = '23514';
  END IF;

  RETURN _server_total;
END;
$function$;
