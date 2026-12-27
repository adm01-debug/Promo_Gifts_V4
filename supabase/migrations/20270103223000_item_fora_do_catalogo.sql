-- Item fora do catalogo: o servidor calcula o preco pelo custo informado; ninguem digita preco.
--
-- Rollback: supabase/rollbacks/20270103223000_rollback.sql
--
-- Pedido do dono em 27/12/2026. Compras (ou o vendedor liberado) informa fornecedor e custo; o preco sai pelo mesmo
-- multiplicador do catalogo. O que foge do normal pede a foto do orcamento do fornecedor. Sem custo ou sem foto o item fica
-- "a_confirmar", vai ao cliente sem valor, e Compras responde pela cotacao. Pedido so fecha com o custo confirmado por Compras.
-- Desconto alem do piso continua com o Coordenador Comercial.
-- Digitar custo e permissao por pessoa, e nasce sem ninguem liberado: sem ela, quem informa o custo e Compras.
-- Nasce desligado: so vale com quote_commercial_rules.manual_item_mode = 'automatico', valor novo que ninguem usa ainda.
-- Depende de 20270103221000. Nada e apagado: custo, decisao e cotacao so acrescentam. Reaplicavel.

do $$
begin
  if to_regprocedure('public.fn_gravacao_inclusa(jsonb, uuid, uuid, text, text, bigint, integer, numeric, numeric)') is null then
    raise exception 'aplique antes a 20270103221000';
  end if;
end $$;

alter table public.quote_commercial_rules drop constraint if exists quote_commercial_rules_manual_item_mode_check;
alter table public.quote_commercial_rules add constraint quote_commercial_rules_manual_item_mode_check
  check (manual_item_mode in ('livre', 'pede_aprovacao', 'automatico'));
comment on column public.quote_commercial_rules.manual_item_mode is
  'Item fora do catalogo: livre, pede_aprovacao para finalizar, ou automatico (preco calculado pelo custo).';

-- parametros e quem digita custo ------------------------------------------------------------------------------------
create table if not exists public.sourced_item_settings (
  singleton                 boolean primary key default true check (singleton),
  cost_entry                text not null default 'liberados' check (cost_entry in ('liberados', 'todos')),
  photo_above               numeric(12, 2) not null default 3500 check (photo_above >= 0),
  min_similar               integer not null default 8 check (min_similar between 0 and 30),
  cost_valid_days           integer not null default 60 check (cost_valid_days between 1 and 365),
  confirm_tolerance_percent numeric(5, 2) not null default 10 check (confirm_tolerance_percent between 0 and 100),
  floor_discount_percent    numeric(5, 2) not null default 10 check (floor_discount_percent between 0 and 100),
  purchase_hours            integer not null default 8 check (purchase_hours between 1 and 200),
  updated_by                uuid default auth.uid(),
  updated_at                timestamptz not null default now()
);
insert into public.sourced_item_settings (singleton) values (true) on conflict do nothing;
comment on table public.sourced_item_settings is
  'Item fora do catalogo: acima de que valor pede foto, quantos parecidos bastam, validade do custo, folga na confirmacao, piso e prazo de Compras.';
comment on column public.sourced_item_settings.cost_entry is
  'liberados: so digita custo quem o administrador liberou em sourced_item_cost_sellers; os demais pedem cotacao a Compras. todos: qualquer vendedor.';
create table if not exists public.sourced_item_cost_sellers (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  allowed    boolean not null default true,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
comment on table public.sourced_item_cost_sellers is
  'Quem o administrador liberou para digitar custo. Nasce vazia. Desliga-se com allowed = false; cada mudanca fica em admin_audit_log.';

create or replace function public.fn_pode_informar_custo()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select auth.uid() is not null and (
       is_supervisor_or_above(auth.uid())
    or (select cost_entry = 'todos' from sourced_item_settings)
    or exists (select 1 from sourced_item_cost_sellers where user_id = auth.uid() and allowed));
$$;
revoke all on function public.fn_pode_informar_custo() from public, anon;
grant execute on function public.fn_pode_informar_custo() to authenticated, service_role;
comment on function public.fn_pode_informar_custo() is 'Quem chama pode digitar o custo de item fora do catalogo?';

-- o item, sem custo ------------------------------------------------------------------------------------------------
create table if not exists public.sourced_items (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations(id) on delete restrict,
  name               text not null check (char_length(btrim(name)) between 3 and 200),
  name_key           text not null,
  category_id        uuid references public.categories(id) on delete set null,
  catalog_product_id uuid references public.products(id) on delete set null,
  is_active          boolean not null default true,
  created_by         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  unique (organization_id, name_key)
);
comment on column public.sourced_items.catalog_product_id is
  'Produto do catalogo equivalente, quando o vendedor escolheu outro fornecedor para o mesmo item.';

-- os custos, so acrescimo ------------------------------------------------------------------------------------------
create table if not exists public.sourced_item_costs (
  id                 uuid primary key default gen_random_uuid(),
  item_id            uuid not null references public.sourced_items(id) on delete restrict,
  source             text not null check (source in ('vendedor', 'compras')),
  crm_supplier_id    text,
  supplier_name      text check (char_length(supplier_name) <= 200),
  entered_cost       numeric(14, 4) not null check (entered_cost > 0 and entered_cost <> 'NaN'),
  unit               text not null default 'peca' check (unit in ('peca', 'duzia', 'cento', 'milheiro', 'lote')),
  pieces_per_unit    integer not null default 1 check (pieces_per_unit between 1 and 1000000),
  unit_cost          numeric(14, 4) generated always as (round(entered_cost / pieces_per_unit, 4)) stored,
  quantity           integer not null check (quantity > 0),
  engraving_included boolean not null default false,
  freight_included   boolean,
  ipi_included       boolean,
  photo_path         text,
  photo_hash         text,
  valid_until        date,
  lead_business_days integer check (lead_business_days between 0 and 365),
  supply_quote_id    text,
  confirmed_by       text,
  note               text check (char_length(note) <= 1000),
  informed_by        uuid default auth.uid(),
  informed_at        timestamptz not null default now(),
  constraint sourced_item_costs_fornecedor check (crm_supplier_id is not null or nullif(btrim(supplier_name), '') is not null),
  constraint sourced_item_costs_custo_minimo check (round(entered_cost / pieces_per_unit, 4) > 0)
);
create index if not exists sourced_item_costs_item_idx on public.sourced_item_costs (item_id, informed_at desc);
create unique index if not exists sourced_item_costs_cotacao_idx
  on public.sourced_item_costs (supply_quote_id) where supply_quote_id is not null;

-- pedidos de cotacao a Compras (Supply) ----------------------------------------------------------------------------
create table if not exists public.sourced_item_requests (
  id              uuid primary key default gen_random_uuid(),
  quote_id        uuid not null,
  quote_item_id   uuid not null,
  item_id         uuid not null references public.sourced_items(id) on delete restrict,
  revision        integer not null check (revision > 0),
  description     text not null,
  quantity        integer not null check (quantity > 0),
  engraving       jsonb,
  crm_supplier_id text,
  supplier_name   text check (char_length(supplier_name) <= 200),
  photo_path      text,
  respond_by      timestamptz,
  note            text check (char_length(note) <= 1000),
  status          text not null default 'aberta' check (status in ('aberta', 'respondida', 'sem_fornecedor', 'cancelada')),
  reason          text,
  requested_by    uuid default auth.uid(),
  requested_at    timestamptz not null default now(),
  closed_at       timestamptz,
  unique (quote_item_id, revision)
);
create index if not exists sourced_item_requests_quote_idx on public.sourced_item_requests (quote_id);
create unique index if not exists sourced_item_requests_uma_aberta_idx
  on public.sourced_item_requests (quote_item_id) where status = 'aberta';

-- o que o sistema decidiu, para comparar com a simulacao depois ----------------------------------------------------
create table if not exists public.quote_item_decisions (
  id            bigint generated always as identity primary key,
  quote_id      uuid not null,
  quote_item_id uuid not null,
  item_id       uuid references public.sourced_items(id) on delete restrict,
  cost_id       uuid references public.sourced_item_costs(id) on delete restrict,
  step          text not null,
  reason        text,
  price_status  text not null,
  low_cost      numeric(14, 4),
  center_cost   numeric(14, 4),
  high_cost     numeric(14, 4),
  similar_count integer,
  unit_cost     numeric(14, 4),
  unit_price    numeric(12, 2),
  quantity      integer,
  group_total   numeric(14, 2),
  photo_repeated boolean not null default false,
  decided_for   uuid,
  decided_at    timestamptz not null default now()
);
comment on column public.quote_item_decisions.group_total is
  'Valor comparado com o limite de foto: soma de todos os itens fora do catalogo do orcamento que estao sem foto.';
comment on column public.quote_item_decisions.photo_repeated is 'A mesma foto ja serviu de prova para outro item.';
create index if not exists quote_item_decisions_quote_idx on public.quote_item_decisions (quote_id, decided_at desc);

alter table public.quote_items add column if not exists sourced_item_id uuid references public.sourced_items(id) on delete restrict;
alter table public.quote_items add column if not exists sourced_cost_id uuid references public.sourced_item_costs(id) on delete restrict;
alter table public.quote_items add column if not exists price_status text;
alter table public.quote_items drop constraint if exists quote_items_price_status_check;
alter table public.quote_items add constraint quote_items_price_status_check check (price_status in ('firme', 'a_confirmar'));
comment on column public.quote_items.price_status is
  'So em item fora do catalogo. a_confirmar = vai ao cliente sem valor, ate Compras responder.';

-- quem le o que ----------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['sourced_item_settings', 'sourced_item_cost_sellers', 'sourced_items', 'sourced_item_costs',
                           'sourced_item_requests', 'quote_item_decisions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
  end loop;
  foreach t in array array['sourced_item_settings', 'sourced_item_cost_sellers'] loop
    execute format('drop trigger if exists trg_segundo_fator on public.%I', t);
    execute format('create trigger trg_segundo_fator before insert or update on public.%I for each statement execute function public.fn_exige_segundo_fator()', t);
    execute format('drop trigger if exists %I on public.%I', 'trg_audit_' || t, t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.fn_audit_row_change()', 'trg_audit_' || t, t);
  end loop;
end $$;
grant update (cost_entry, photo_above, min_similar, cost_valid_days, confirm_tolerance_percent, floor_discount_percent, purchase_hours,
              updated_by, updated_at) on public.sourced_item_settings to authenticated;
grant insert, update on public.sourced_item_cost_sellers to authenticated;

drop policy if exists sourced_item_settings_ler on public.sourced_item_settings;
create policy sourced_item_settings_ler on public.sourced_item_settings for select to authenticated
  using (public.is_supervisor_or_above((select auth.uid())));
drop policy if exists sourced_item_settings_alterar on public.sourced_item_settings;
create policy sourced_item_settings_alterar on public.sourced_item_settings for update to authenticated
  using (public.is_admin((select auth.uid()))) with check (public.is_admin((select auth.uid())));
drop policy if exists sourced_item_cost_sellers_ler on public.sourced_item_cost_sellers;
create policy sourced_item_cost_sellers_ler on public.sourced_item_cost_sellers for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin((select auth.uid())));
drop policy if exists sourced_item_cost_sellers_criar on public.sourced_item_cost_sellers;
create policy sourced_item_cost_sellers_criar on public.sourced_item_cost_sellers for insert to authenticated
  with check (public.is_admin((select auth.uid())));
drop policy if exists sourced_item_cost_sellers_alterar on public.sourced_item_cost_sellers;
create policy sourced_item_cost_sellers_alterar on public.sourced_item_cost_sellers for update to authenticated
  using (public.is_admin((select auth.uid()))) with check (public.is_admin((select auth.uid())));
drop policy if exists sourced_items_ler on public.sourced_items;
create policy sourced_items_ler on public.sourced_items for select to authenticated
  using (public.user_is_org_member(organization_id));
-- quem esta liberado le o custo que ele mesmo digitou; o de Compras chega ao vendedor so como preco
drop policy if exists sourced_item_costs_ler on public.sourced_item_costs;
create policy sourced_item_costs_ler on public.sourced_item_costs for select to authenticated
  using (public.is_supervisor_or_above((select auth.uid()))
         or (source = 'vendedor' and informed_by = (select auth.uid()) and (select public.fn_pode_informar_custo())));
drop policy if exists sourced_item_requests_ler on public.sourced_item_requests;
create policy sourced_item_requests_ler on public.sourced_item_requests for select to authenticated
  using (exists (select 1 from public.quotes q where q.id = quote_id));
drop policy if exists quote_item_decisions_ler on public.quote_item_decisions;
create policy quote_item_decisions_ler on public.quote_item_decisions for select to authenticated
  using (public.is_supervisor_or_above((select auth.uid())));

-- foto do orcamento do fornecedor: deposito fechado, cada um na sua pasta, sem trocar nem apagar
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cotacoes-de-item', 'cotacoes-de-item', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists cotacoes_de_item_enviar on storage.objects;
create policy cotacoes_de_item_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'cotacoes-de-item' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists cotacoes_de_item_ler on storage.objects;
create policy cotacoes_de_item_ler on storage.objects for select to authenticated
  using (bucket_id = 'cotacoes-de-item'
         and (split_part(name, '/', 1) = (select auth.uid())::text or public.is_supervisor_or_above((select auth.uid()))));
-- contas: so o servidor ----------------------------------------------------------------------------------------------
create or replace function public.fn_item_fora_multiplicador(p_organization_id uuid)
returns numeric
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select 1 + markup_percent / 100
    from markup_configurations
   where is_active and markup_percent > 0 and (organization_id is null or organization_id = p_organization_id)
     and supplier_id is null and category_id is null and product_id is null and variant_id is null
   order by (organization_id is not null) desc, priority, created_at
   limit 1;
$$;
revoke all on function public.fn_item_fora_multiplicador(uuid) from public, anon, authenticated;

create or replace function public.fn_item_fora_preco(p_cost_id uuid)
returns numeric
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select round(c.unit_cost * fn_item_fora_multiplicador(i.organization_id), 2)
    from sourced_item_costs c join sourced_items i on i.id = c.item_id
   where c.id = p_cost_id;
$$;
revoke all on function public.fn_item_fora_preco(uuid) from public, anon, authenticated;

-- busca de parecidos: o nome sem acento nem maiuscula. O indice vem na 20270103223500: sem ele cada item le o catalogo inteiro
create or replace function public.fn_texto_de_busca(p_texto text)
returns text
language sql
immutable
parallel safe
strict
set search_path = pg_catalog, pg_temp
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_texto));
$$;
-- quem grava produto calcula esse indice com a propria permissao
revoke all on function public.fn_texto_de_busca(text) from public, anon;
grant execute on function public.fn_texto_de_busca(text) to authenticated, service_role;

create or replace function public.fn_produtos_parecidos(p_nome text)
returns table (product_id uuid, semelhanca real)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_nome text := fn_texto_de_busca(btrim(p_nome));
  v_corte text := current_setting('pg_trgm.word_similarity_threshold', true);
begin
  -- o indice usa o corte da sessao: vale 0,45 so para esta busca
  perform set_config('pg_trgm.word_similarity_threshold', '0.45', true);
  return query
    select p.id, extensions.word_similarity(v_nome, fn_texto_de_busca(p.name))
      from products p
     where p.is_active and v_nome operator(extensions.<%) fn_texto_de_busca(p.name);
  perform set_config('pg_trgm.word_similarity_threshold', coalesce(nullif(v_corte, ''), '0.6'), true);
end;
$$;
revoke all on function public.fn_produtos_parecidos(text) from public, anon, authenticated;

-- faixa de custo dos parecidos: P10 e P97,5 de uma curva log-normal com folga
create or replace function public.fn_faixa_de_custo(p_nome text)
returns table (quantos integer, centro numeric, baixo numeric, alto numeric)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with top as (
    select ln(p.cost_price) as l
      from fn_produtos_parecidos(p_nome) x join products p on p.id = x.product_id
     where p.cost_price > 0
     order by x.semelhanca desc, p.id limit 30)
  select count(*)::integer, round(exp(avg(l))::numeric, 4),
         round(exp(avg(l) - 1.28 * sqrt(coalesce(var_pop(l), 0) + 0.16))::numeric, 4),
         round(exp(avg(l) + 1.96 * sqrt(coalesce(var_pop(l), 0) + 0.16))::numeric, 4)
    from top;
$$;
revoke all on function public.fn_faixa_de_custo(text) from public, anon, authenticated;

-- em que degrau o item cai. p_total: soma de tudo o que esta fora do catalogo e sem foto no orcamento, para nao dividir e fugir da foto
create or replace function public.fn_item_fora_avaliar(p_cost_id uuid, p_quantity integer, p_total numeric, p_seller uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_cfg sourced_item_settings%rowtype;
  v_custo sourced_item_costs%rowtype;
  v_f record;
  v_motivo text;
  v_degrau text := '3';
begin
  select * into v_cfg from sourced_item_settings;
  select * into v_custo from sourced_item_costs where id = p_cost_id;
  if not found then
    return jsonb_build_object('price_status', 'a_confirmar', 'degrau', '4', 'motivo', 'sem_custo');
  end if;
  if coalesce(v_custo.valid_until, v_custo.informed_at::date + v_cfg.cost_valid_days) < current_date then
    return jsonb_build_object('price_status', 'a_confirmar', 'degrau', '4', 'motivo', 'custo_vencido');
  end if;
  -- custo cotado para muito mais pecas nao vale para poucas
  if p_quantity::bigint * 2 < v_custo.quantity then
    return jsonb_build_object('price_status', 'a_confirmar', 'degrau', '4', 'motivo', 'quantidade_menor');
  end if;
  if v_custo.source = 'compras' then
    return jsonb_build_object('price_status', 'firme', 'degrau', '2', 'motivo', 'confirmado_por_compras');
  end if;

  select f.* into v_f from sourced_items s, fn_faixa_de_custo(s.name) f where s.id = v_custo.item_id;
  if p_total > v_cfg.photo_above then
    v_motivo := 'valor_alto'; v_degrau := '3b';
  elsif v_f.quantos < v_cfg.min_similar then
    v_motivo := 'poucos_parecidos'; v_degrau := '3a';
  elsif v_custo.unit_cost < v_f.baixo or v_custo.unit_cost > v_f.alto then
    v_motivo := 'custo_fora_da_faixa'; v_degrau := '3a';
  elsif (select count(*) from sourced_item_costs v
          join lateral (select c.unit_cost from sourced_item_costs c
                         where c.item_id = v.item_id and c.source = 'compras' and c.informed_at > v.informed_at
                         order by c.informed_at limit 1) c on true
         where v.source = 'vendedor' and v.informed_by = p_seller and v.informed_at > now() - interval '90 days'
           and c.unit_cost > v.unit_cost * (1 + v_cfg.confirm_tolerance_percent / 100)) >= 2 then
    v_motivo := 'historico'; v_degrau := '3b';
  end if;
  return jsonb_build_object(
    'price_status', case when v_motivo is not null and v_custo.photo_path is null then 'a_confirmar' else 'firme' end,
    'degrau', v_degrau, 'motivo', v_motivo, 'pede_foto', v_motivo is not null and v_custo.photo_path is null,
    'quantos', v_f.quantos, 'centro', v_f.centro, 'baixo', v_f.baixo, 'alto', v_f.alto);
end;
$$;
revoke all on function public.fn_item_fora_avaliar(uuid, integer, numeric, uuid) from public, anon, authenticated;

-- o custo ja passou por Compras? "custo_subiu": acima da folga, o preco tem de ser refeito
create or replace function public.fn_item_fora_confirmacao(p_quote_item_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select case when i.sourced_item_id is null then null
              when i.price_status is distinct from 'firme' then 'falta_custo'
              when c.source = 'compras' then 'confirmado'
              when n.unit_cost is null then 'falta_confirmar'
              when n.unit_cost > c.unit_cost * (1 + s.confirm_tolerance_percent / 100) then 'custo_subiu'
              else 'confirmado' end
    from quote_items i
    cross join sourced_item_settings s
    left join sourced_item_costs c on c.id = i.sourced_cost_id
    left join lateral (select x.unit_cost from sourced_item_costs x
                        where x.item_id = i.sourced_item_id and x.source = 'compras' and x.informed_at >= c.informed_at
                          and i.quantity::bigint * 2 >= x.quantity
                        order by x.informed_at desc limit 1) n on true
   where i.id = p_quote_item_id;
$$;
revoke all on function public.fn_item_fora_confirmacao(uuid) from public, anon, authenticated;
grant execute on function public.fn_item_fora_confirmacao(uuid) to service_role;

-- telas ------------------------------------------------------------------------------------------------------------
-- 3 parecidos do catalogo, sem custo
create or replace function public.fn_catalogo_parecidos(p_nome text)
returns table (product_id uuid, name text, sku text, sale_price numeric, image_url text, stock_quantity integer)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select p.id, p.name::text, p.sku::text, p.sale_price, p.primary_image_url::text, p.stock_quantity::integer
    from fn_produtos_parecidos(case when auth.uid() is not null and char_length(btrim(p_nome)) between 3 and 200 then p_nome end) x
    join products p on p.id = x.product_id
   where p.is_deleted is not true and p.sale_price > 0
   order by x.semelhanca desc, (coalesce(p.stock_quantity, 0) > 0) desc, p.sale_price, p.id
   limit 3;
$$;
revoke all on function public.fn_catalogo_parecidos(text) from public, anon;
grant execute on function public.fn_catalogo_parecidos(text) to authenticated, service_role;

create or replace function public.fn_item_fora_foto(p_caminho text)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_hash text;
begin
  if p_caminho is null then return null; end if;
  select coalesce(nullif(o.metadata ->> 'eTag', ''), o.id::text) into v_hash
    from storage.objects o
   where o.bucket_id = 'cotacoes-de-item' and o.name = p_caminho and split_part(o.name, '/', 1) = auth.uid()::text;
  if not found then
    raise exception 'A foto do orçamento do fornecedor não foi encontrada. Envie de novo.' using errcode = '23514', hint = 'item_fora_foto';
  end if;
  return v_hash;
end;
$$;
revoke all on function public.fn_item_fora_foto(text) from public, anon, authenticated;

-- guarda o item (e o custo, de quem pode); devolve o preco e o que falta. Nunca devolve custo nem faixa em custo
create or replace function public.fn_item_fora_salvar(p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_eu uuid := auth.uid();
  v_org uuid := nullif(p_dados ->> 'organization_id', '')::uuid;
  v_nome text := btrim(regexp_replace(coalesce(p_dados ->> 'name', ''), '\s+', ' ', 'g'));
  v_qtd integer := (p_dados ->> 'quantity')::integer;
  v_unidade text := coalesce(nullif(p_dados ->> 'unit', ''), 'peca');
  v_pecas integer;
  v_foto text := nullif(btrim(p_dados ->> 'photo_path'), '');
  v_hash text;
  v_item uuid;
  v_custo uuid;
  v_preco numeric;
  v_mult numeric;
  v_aval jsonb;
  v_da_linha uuid;
  v_vendedor uuid;
begin
  if v_eu is null or v_org is null or not user_is_org_member(v_org) then
    raise exception 'Você não tem acesso a esta empresa.' using errcode = '42501';
  end if;
  if (select manual_item_mode from quote_commercial_rules limit 1) is distinct from 'automatico' then
    raise exception 'O item fora do catálogo ainda não foi ligado.' using errcode = '23514', hint = 'item_fora_desligado';
  end if;
  if char_length(v_nome) not between 3 and 200 then
    raise exception 'Escreva o nome do item (de 3 a 200 letras).' using errcode = '23514';
  end if;
  if coalesce(v_qtd, 0) <= 0 then
    raise exception 'Informe a quantidade.' using errcode = '23514';
  end if;
  if nullif(p_dados ->> 'cost', '') is not null and not fn_pode_informar_custo() then
    raise exception 'O custo é informado por Compras. Peça a cotação deste item.' using errcode = '42501', hint = 'item_fora_sem_permissao_de_custo';
  end if;
  v_mult := fn_item_fora_multiplicador(v_org);
  if v_mult is null then
    raise exception 'Falta o multiplicador geral de preço na tabela de markup.' using errcode = '23514';
  end if;

  insert into sourced_items (organization_id, name, name_key, category_id, catalog_product_id, created_by)
  values (v_org, v_nome, fn_texto_sem_enfeite(v_nome), nullif(p_dados ->> 'category_id', '')::uuid,
          nullif(p_dados ->> 'catalog_product_id', '')::uuid, v_eu)
  on conflict (organization_id, name_key) do update set is_active = true
  returning id into v_item;

  if nullif(p_dados ->> 'cost', '') is not null then
    v_pecas := case v_unidade when 'peca' then 1 when 'duzia' then 12 when 'cento' then 100 when 'milheiro' then 1000
                              else (p_dados ->> 'pieces_per_unit')::integer end;
    if v_pecas is null then
      raise exception 'Diga quantas peças vêm no lote.' using errcode = '23514';
    end if;
    -- so algarismos: "NaN" e infinito tambem sao numero para o banco
    if p_dados ->> 'cost' !~ '^[0-9]{1,10}(\.[0-9]+)?$' or (p_dados ->> 'cost')::numeric <= 0 or v_pecas <= 0 then
      raise exception 'Informe um custo maior que zero.' using errcode = '23514', hint = 'item_fora_custo_invalido';
    end if;
    if nullif(p_dados ->> 'crm_supplier_id', '') is null and nullif(btrim(p_dados ->> 'supplier_name'), '') is null then
      raise exception 'Informe o fornecedor.' using errcode = '23514';
    end if;
    v_hash := fn_item_fora_foto(v_foto);
    insert into sourced_item_costs (item_id, source, crm_supplier_id, supplier_name, entered_cost, unit, pieces_per_unit, quantity,
                                    engraving_included, freight_included, ipi_included, photo_path, photo_hash, note, informed_by)
    values (v_item, 'vendedor', nullif(p_dados ->> 'crm_supplier_id', ''), nullif(btrim(p_dados ->> 'supplier_name'), ''),
            (p_dados ->> 'cost')::numeric, v_unidade, v_pecas, v_qtd, coalesce((p_dados ->> 'engraving_included')::boolean, false),
            (p_dados ->> 'freight_included')::boolean, (p_dados ->> 'ipi_included')::boolean, v_foto, v_hash,
            nullif(btrim(p_dados ->> 'note'), ''), v_eu)
    returning id into v_custo;
  else
    -- mudou so a quantidade: o custo que a linha ja tem continua, mesmo informado pelo supervisor
    select i.sourced_cost_id, coalesce(q.seller_id, q.created_by) into v_da_linha, v_vendedor
      from quote_items i join quotes q on q.id = i.quote_id
     where i.id = nullif(p_dados ->> 'quote_item_id', '')::uuid and i.sourced_item_id = v_item and q.organization_id = v_org
       and (v_eu = coalesce(q.seller_id, q.created_by) or is_supervisor_or_above(v_eu) or has_role(v_eu, 'coordenador'::app_role));
    -- ja cotado por Compras, para esta quantidade e dentro da validade: reaproveita. Vale o mais novo
    select c.id into v_custo
      from sourced_item_costs c
     where c.item_id = v_item
       and (nullif(p_dados ->> 'crm_supplier_id', '') is null or c.crm_supplier_id = p_dados ->> 'crm_supplier_id')
       and (c.id = v_da_linha
            or (c.source = 'compras' and v_qtd::bigint * 2 >= c.quantity
                and coalesce(c.valid_until, c.informed_at::date + (select cost_valid_days from sourced_item_settings)) >= current_date))
     order by c.informed_at desc limit 1;
  end if;

  v_preco := fn_item_fora_preco(v_custo);
  v_aval := fn_item_fora_avaliar(v_custo, v_qtd, v_preco * v_qtd, coalesce(v_vendedor, v_eu));
  return jsonb_build_object(
    'sourced_item_id', v_item, 'sourced_cost_id', v_custo, 'name', v_nome,
    'price_status', v_aval ->> 'price_status', 'motivo', v_aval ->> 'motivo',
    'pede_foto', coalesce((v_aval ->> 'pede_foto')::boolean, false),
    -- enquanto a_confirmar, o item vai ao orcamento sem valor
    'unit_price', case when v_aval ->> 'price_status' = 'firme' then v_preco end,
    'faixa_de_venda', case when v_aval ? 'baixo' and fn_pode_informar_custo() then
      jsonb_build_object('de', round((v_aval ->> 'baixo')::numeric * v_mult, 2), 'ate', round((v_aval ->> 'alto')::numeric * v_mult, 2)) end,
    'foto_repetida', v_hash is not null and exists (
      select 1 from sourced_item_costs c where c.photo_hash = v_hash and c.item_id <> v_item));
end;
$$;
revoke all on function public.fn_item_fora_salvar(jsonb) from public, anon;
grant execute on function public.fn_item_fora_salvar(jsonb) to authenticated, service_role;

-- na linha do orcamento: nome, empresa, situacao e preco sao os do servidor ----------------------------------------
create or replace function public.fn_quote_items_fora()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_q record;
  v_item sourced_items%rowtype;
  v_preco numeric;
begin
  if new.product_id is not null or (new.sourced_item_id is null and new.sourced_cost_id is null) then
    new.sourced_item_id := null; new.sourced_cost_id := null; new.price_status := null;
    return new;
  end if;
  -- orcamento pronto nao muda quando o custo vence ou a regra muda
  if tg_op = 'UPDATE' and (new.sourced_item_id, new.sourced_cost_id, new.product_name, new.quantity, new.unit_price, new.product_id)
       is not distinct from (old.sourced_item_id, old.sourced_cost_id, old.product_name, old.quantity, old.unit_price, old.product_id) then
    new.price_status := old.price_status;
    return new;
  end if;
  select q.organization_id, coalesce(q.seller_id, q.created_by) as vendedor into v_q from quotes q where q.id = new.quote_id;
  new.sourced_item_id := coalesce(new.sourced_item_id, (select item_id from sourced_item_costs where id = new.sourced_cost_id));
  select * into v_item from sourced_items where id = new.sourced_item_id;
  if not found or v_item.organization_id is distinct from v_q.organization_id
     or (new.sourced_cost_id is not null and not exists (
           select 1 from sourced_item_costs c where c.id = new.sourced_cost_id and c.item_id = new.sourced_item_id
              and (c.source = 'compras' or c.informed_by in (v_q.vendedor, auth.uid())
                   -- o custo que o supervisor informou nesta linha continua dela
                   or (tg_op = 'UPDATE' and c.id = old.sourced_cost_id)))) then
    raise exception 'O custo de "%" não é deste item. Refaça o item.', new.product_name using errcode = '23514', hint = 'item_fora';
  end if;
  if fn_texto_sem_enfeite(new.product_name) <> v_item.name_key then
    raise exception 'O nome de "%" mudou. Para outro item, comece de novo.', v_item.name using errcode = '23514', hint = 'item_fora';
  end if;
  -- a tabela exige cor em toda linha; aqui ela so existe quando o vendedor escreve
  new.color_name := coalesce(nullif(btrim(new.color_name), ''), 'Única');
  v_preco := fn_item_fora_preco(new.sourced_cost_id);
  new.price_status := fn_item_fora_avaliar(new.sourced_cost_id, new.quantity, v_preco * new.quantity, v_q.vendedor) ->> 'price_status';
  if new.price_status = 'a_confirmar' then
    v_preco := 0;
  elsif auth.uid() is null or is_supervisor_or_above(auth.uid()) then
    return new;
  end if;
  if new.unit_price is distinct from v_preco then
    raise exception '%', case when new.price_status = 'a_confirmar'
        then format('O valor de "%s" está em confirmação. Salve o item sem valor.', new.product_name)
        else format('O preço de "%s" é %s. Atualize o item antes de salvar.', new.product_name, v_preco) end
      using errcode = '23514', hint = 'item_fora_preco';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_quote_items_fora() from public, anon, authenticated;
drop trigger if exists trg_quote_items_fora on public.quote_items;
create trigger trg_quote_items_fora before insert or update on public.quote_items
  for each row execute function public.fn_quote_items_fora();

-- ao finalizar: linha sem produto precisa ter item e custo, ou estar em confirmacao; o que esta sem foto soma -------
create or replace function public.fn_quote_itens_fora_no_fim()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_q record;
  v_id uuid;
  v_linha uuid;
  r record;
  v_aval jsonb;
  v_total numeric;
  v_repetida boolean;
begin
  if tg_table_name = 'quotes' then
    if tg_op = 'UPDATE' and (new.status is not distinct from old.status or old.status <> 'draft') then return null; end if;
    v_id := new.id;
  else
    if tg_op = 'UPDATE' and (new.product_id, new.product_name, new.quantity, new.unit_price, new.sourced_item_id, new.sourced_cost_id)
         is not distinct from (old.product_id, old.product_name, old.quantity, old.unit_price, old.sourced_item_id, old.sourced_cost_id) then
      return null;
    end if;
    v_id := new.quote_id;
    v_linha := new.id;
  end if;
  if (select manual_item_mode from quote_commercial_rules limit 1) is distinct from 'automatico' then return null; end if;
  select q.status, q.quote_number, coalesce(q.seller_id, q.created_by) as vendedor into v_q from quotes q where q.id = v_id;
  if not found or v_q.status in ('draft', 'rejected', 'expired', 'converted', 'cancelled') then return null; end if;

  for r in
    select i.*, c.unit_cost, c.photo_hash, c.source = 'vendedor' and c.photo_path is null as sem_foto
      from quote_items i
      left join sourced_item_costs c on c.id = i.sourced_cost_id
     where i.quote_id = v_id and i.product_id is null and (v_linha is null or i.id = v_linha)
     order by i.sort_order, i.id
  loop
    if r.sourced_item_id is null then
      raise exception '%', case when nullif(btrim(r.product_sku), '') is not null
          then format('"%s" saiu do catálogo. Escolha outro produto ou peça a cotação.', r.product_name)
          else format('"%s" não é do catálogo. Informe o fornecedor e o custo, ou peça a cotação.', r.product_name) end
        using errcode = '23514', hint = 'item_fora_sem_custo';
    end if;
    -- o orcamento e a linha mudaram juntos: a linha ja foi conferida nesta gravacao
    continue when v_linha is not null and exists (
      select 1 from quote_item_decisions d
       where d.quote_item_id = r.id and d.cost_id is not distinct from r.sourced_cost_id and d.quantity = r.quantity
         and d.unit_price = r.unit_price and d.price_status = r.price_status and d.decided_at = now());
    -- nao depende do nome do fornecedor: escrito de dois jeitos, ele ainda soma
    if r.sem_foto then
      select sum(i.unit_price * i.quantity) into v_total
        from quote_items i join sourced_item_costs c on c.id = i.sourced_cost_id
       where i.quote_id = v_id and i.product_id is null and c.source = 'vendedor' and c.photo_path is null;
    else
      v_total := r.unit_price * r.quantity;
    end if;
    v_aval := fn_item_fora_avaliar(r.sourced_cost_id, r.quantity, v_total, v_q.vendedor);
    if r.price_status = 'firme' and v_aval ->> 'motivo' = 'valor_alto' and (v_aval ->> 'pede_foto')::boolean then
      raise exception 'Os itens fora do catálogo sem foto somam mais do que o limite. Anexe a foto do orçamento do fornecedor de "%".', r.product_name
        using errcode = '23514', hint = 'item_fora_foto';
    end if;
    if not exists (select 1 from quote_item_decisions d
                    where d.quote_item_id = r.id and d.cost_id is not distinct from r.sourced_cost_id
                      and d.quantity = r.quantity and d.unit_price = r.unit_price and d.price_status = r.price_status) then
      v_repetida := r.photo_hash is not null and exists (
        select 1 from sourced_item_costs c where c.photo_hash = r.photo_hash and c.item_id <> r.sourced_item_id);
      insert into quote_item_decisions (quote_id, quote_item_id, item_id, cost_id, step, reason, price_status, low_cost, center_cost,
                                        high_cost, similar_count, unit_cost, unit_price, quantity, group_total, photo_repeated, decided_for)
      values (v_id, r.id, r.sourced_item_id, r.sourced_cost_id, v_aval ->> 'degrau', v_aval ->> 'motivo', r.price_status,
              (v_aval ->> 'baixo')::numeric, (v_aval ->> 'centro')::numeric, (v_aval ->> 'alto')::numeric, (v_aval ->> 'quantos')::integer,
              r.unit_cost, r.unit_price, r.quantity, v_total, v_repetida, v_q.vendedor);
      if v_repetida then
        insert into workspace_notifications (user_id, title, message, type, category, action_url, metadata, idempotency_key)
        select distinct u.user_id, 'Mesma foto em itens diferentes',
               format('No orçamento %s, a foto do orçamento do fornecedor de "%s" já foi usada em outro item. Pode ser um orçamento com vários itens. Confira.',
                      coalesce(v_q.quote_number, ''), r.product_name),
               'warning', 'quotes', '/orcamentos/' || v_id, jsonb_build_object('quote_id', v_id, 'quote_item_id', r.id),
               'foto_repetida:' || u.user_id || ':' || v_id || ':' || r.photo_hash
          from user_roles u join profiles p on p.user_id = u.user_id and coalesce(p.is_active, true)
         where u.role in ('supervisor'::app_role, 'admin'::app_role)
        on conflict (idempotency_key) do nothing;
      end if;
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function public.fn_quote_itens_fora_no_fim() from public, anon, authenticated;
drop trigger if exists trg_quotes_itens_fora_no_fim on public.quotes;
create constraint trigger trg_quotes_itens_fora_no_fim after insert or update of status on public.quotes
  deferrable initially deferred for each row execute function public.fn_quote_itens_fora_no_fim();
drop trigger if exists trg_quote_items_fora_no_fim on public.quote_items;
create constraint trigger trg_quote_items_fora_no_fim after insert or update on public.quote_items
  deferrable initially deferred for each row execute function public.fn_quote_itens_fora_no_fim();

-- cotacao com Compras ----------------------------------------------------------------------------------------------
create or replace function public.fn_item_fora_abrir_cotacao(p_quote_item_id uuid, p_dados jsonb, p_por uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_rev integer;
  v_id uuid;
begin
  update sourced_item_requests set status = 'cancelada', reason = 'nova_revisao', closed_at = now()
   where quote_item_id = p_quote_item_id and status = 'aberta';
  select coalesce(max(revision), 0) + 1 into v_rev from sourced_item_requests where quote_item_id = p_quote_item_id;
  insert into sourced_item_requests (quote_id, quote_item_id, item_id, revision, description, quantity, engraving, crm_supplier_id,
                                     supplier_name, photo_path, respond_by, note, requested_by)
  select i.quote_id, i.id, i.sourced_item_id, v_rev, i.product_name, i.quantity,
         (select jsonb_agg(jsonb_build_object('tecnica', p.technique_name, 'local', p.location_name, 'cores', p.colors_count) order by p.created_at, p.id)
            from quote_item_personalizations p where p.quote_item_id = i.id),
         nullif(p_dados ->> 'crm_supplier_id', ''), nullif(btrim(p_dados ->> 'supplier_name'), ''), nullif(btrim(p_dados ->> 'photo_path'), ''),
         nullif(p_dados ->> 'respond_by', '')::timestamptz, nullif(btrim(p_dados ->> 'note'), ''), p_por
    from quote_items i where i.id = p_quote_item_id
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'revisao', v_rev);
end;
$$;
revoke all on function public.fn_item_fora_abrir_cotacao(uuid, jsonb, uuid) from public, anon, authenticated;

create or replace function public.fn_item_fora_pedir_cotacao(p_quote_item_id uuid, p_dados jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_i record;
begin
  select i.sourced_item_id, q.status, coalesce(q.seller_id, q.created_by) as vendedor, q.organization_id
    into v_i
    from quote_items i join quotes q on q.id = i.quote_id
   where i.id = p_quote_item_id
   for update of i;
  if not found or auth.uid() is null
     or not (auth.uid() = v_i.vendedor or (user_is_org_member(v_i.organization_id)
             and (is_supervisor_or_above(auth.uid()) or has_role(auth.uid(), 'coordenador'::app_role)))) then
    raise exception 'Item não encontrado.' using errcode = '42501';
  end if;
  if v_i.sourced_item_id is null then
    raise exception 'Só item fora do catálogo vai para cotação.' using errcode = '23514';
  end if;
  if v_i.status in ('rejected', 'expired', 'converted', 'cancelled') then
    raise exception 'Este orçamento já foi encerrado.' using errcode = '23514';
  end if;
  perform fn_item_fora_foto(nullif(btrim(p_dados ->> 'photo_path'), ''));
  return fn_item_fora_abrir_cotacao(p_quote_item_id, p_dados, auth.uid());
end;
$$;
revoke all on function public.fn_item_fora_pedir_cotacao(uuid, jsonb) from public, anon;
grant execute on function public.fn_item_fora_pedir_cotacao(uuid, jsonb) to authenticated, service_role;

-- resposta do Supply (cotacao.respondida): so o servidor chama. Nao mexe no orcamento: avisa o vendedor, que atualiza e reenvia
create or replace function public.fn_item_fora_responder_cotacao(p_evento jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_r sourced_item_requests%rowtype;
  v_custo uuid;
  v_falta text;
  v_q record;
  v_situacao text;
begin
  select * into v_r from sourced_item_requests
   where quote_item_id = (p_evento ->> 'gifts_item_id')::uuid and quote_id = (p_evento ->> 'gifts_orcamento_id')::uuid
     and revision = (p_evento ->> 'revisao')::integer
   for update;
  if not found then
    raise exception 'Pedido de cotação não encontrado.' using errcode = 'P0002';
  end if;
  if v_r.status <> 'aberta' then
    return jsonb_build_object('ignorada', true, 'motivo', v_r.status);
  end if;
  if p_evento ->> 'resultado' = 'cotado' then
    select string_agg(c, ', ') into v_falta
      from unnest(array['custo_unitario', 'quantidade_cotada', 'validade_ate', 'prazo_entrega_dias_uteis', 'singu_fornecedor_id',
                        'frete_incluso', 'ipi_incluso', 'gravacao_inclusa']) c
     where nullif(p_evento ->> c, '') is null
        or (c = 'custo_unitario' and p_evento ->> c !~ '^[0-9]{1,10}(\.[0-9]+)?$');
  elsif p_evento ->> 'resultado' = 'sem_fornecedor' then
    v_falta := case when nullif(btrim(p_evento ->> 'motivo'), '') is null then 'motivo' end;
  else
    v_falta := 'resultado';
  end if;
  if v_falta is not null then
    raise exception 'Resposta de cotação incompleta: %.', v_falta using errcode = '23514';
  end if;
  if p_evento ->> 'resultado' = 'cotado' then
    insert into sourced_item_costs (item_id, source, crm_supplier_id, entered_cost, quantity, engraving_included, freight_included,
                                    ipi_included, valid_until, lead_business_days, supply_quote_id, confirmed_by, informed_by)
    values (v_r.item_id, 'compras', p_evento ->> 'singu_fornecedor_id', (p_evento ->> 'custo_unitario')::numeric,
            (p_evento ->> 'quantidade_cotada')::integer, (p_evento ->> 'gravacao_inclusa')::boolean, (p_evento ->> 'frete_incluso')::boolean,
            (p_evento ->> 'ipi_incluso')::boolean, (p_evento ->> 'validade_ate')::date, (p_evento ->> 'prazo_entrega_dias_uteis')::integer,
            nullif(p_evento ->> 'supply_cotacao_id', ''), p_evento ->> 'dp_colaborador_id', null)
    returning id into v_custo;
  end if;
  update sourced_item_requests
     set status = case when v_custo is not null then 'respondida' else 'sem_fornecedor' end, closed_at = now(),
         reason = case when v_custo is null then left(p_evento ->> 'motivo', 500) end
   where id = v_r.id;
  select q.id, q.quote_number, q.status, coalesce(q.seller_id, q.created_by) as vendedor into v_q from quotes q where q.id = v_r.quote_id;
  v_situacao := fn_item_fora_confirmacao(v_r.quote_item_id);
  insert into workspace_notifications (user_id, title, message, type, category, action_url, metadata)
  select v_q.vendedor,
         case when v_custo is null then 'Compras não achou fornecedor'
              when v_q.status = 'approved' and v_situacao = 'confirmado' then 'Custo confirmado'
              when v_q.status = 'approved' then 'O valor mudou: falta o cliente'
              else 'Cotação respondida' end,
         format('"%s", orçamento %s: %s', v_r.description, coalesce(v_q.quote_number, ''),
                case when v_custo is null then left(p_evento ->> 'motivo', 200)
                     when v_q.status = 'approved' and v_situacao = 'confirmado' then 'Compras confirmou. O pedido segue sem mudança de preço.'
                     when v_q.status = 'approved' then 'o preço que o cliente aprovou mudou. Atualize o valor em uma nova versão e envie ao cliente.'
                     else 'o valor já pode ser atualizado e reenviado.' end),
         'info', 'quotes', '/orcamentos/' || v_q.id, jsonb_build_object('quote_id', v_q.id, 'quote_item_id', v_r.quote_item_id)
   where v_q.vendedor is not null;
  -- confirmado depois da aprovacao: quem chama avisa o Champions, que segura o pedido ate aqui
  return jsonb_build_object('ok', true, 'cotado', v_custo is not null, 'situacao', v_situacao,
                            'avisar_champions', v_q.status = 'approved' and v_situacao is not distinct from 'confirmado');
end;
$$;
revoke all on function public.fn_item_fora_responder_cotacao(jsonb) from public, anon, authenticated;
grant execute on function public.fn_item_fora_responder_cotacao(jsonb) to service_role;

-- item removido ou orcamento encerrado: a cotacao aberta fecha, para Compras nao cotar a toa. Cliente aprovou: abre a confirmacao
create or replace function public.fn_item_fora_fecha_cotacao()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_table_name = 'quote_items' then
    update sourced_item_requests set status = 'cancelada', reason = 'item_removido', closed_at = now()
     where quote_item_id = old.id and status = 'aberta';
  elsif new.status is distinct from old.status and new.status in ('rejected', 'expired', 'cancelled') then
    update sourced_item_requests set status = 'cancelada', closed_at = now(),
           reason = case when new.status = 'expired' then 'orcamento_vencido' else 'orcamento_perdido' end
     where quote_id = new.id and status = 'aberta';
  elsif new.status = 'approved' and old.status is distinct from 'approved' then
    perform fn_item_fora_abrir_cotacao(i.id, jsonb_build_object('note', 'O cliente aprovou. Confirme o custo para o pedido sair.',
              'crm_supplier_id', c.crm_supplier_id, 'supplier_name', c.supplier_name), null)
       from quote_items i left join sourced_item_costs c on c.id = i.sourced_cost_id
      where i.quote_id = new.id and i.sourced_item_id is not null
        and fn_item_fora_confirmacao(i.id) in ('falta_custo', 'falta_confirmar')
        and not exists (select 1 from sourced_item_requests s where s.quote_item_id = i.id and s.status = 'aberta');
  end if;
  return null;
end;
$$;
revoke all on function public.fn_item_fora_fecha_cotacao() from public, anon, authenticated;
drop trigger if exists trg_quote_items_fecha_cotacao on public.quote_items;
create trigger trg_quote_items_fecha_cotacao after delete on public.quote_items
  for each row execute function public.fn_item_fora_fecha_cotacao();
drop trigger if exists trg_quotes_fecha_cotacao on public.quotes;
create trigger trg_quotes_fecha_cotacao after update of status on public.quotes
  for each row execute function public.fn_item_fora_fecha_cotacao();

create or replace function public.fn_quote_motivos_texto(p_motivos text[])
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(string_agg(case m when 'item_manual' then 'item digitado à mão'
                                    when 'item_abaixo_do_piso' then 'item fora do catálogo com desconto abaixo do piso'
                                    when 'item_diferente_do_catalogo' then 'nome ou código diferente do catálogo'
                                    when 'gravacao_abaixo_da_tabela' then 'gravação abaixo do menor preço da tabela'
                                    when 'gravacao_sem_custo' then 'gravação sem custo'
                                    when 'gravacao_fora_da_tabela' then 'gravação fora da tabela oficial'
                                    else m end, ', ' order by n), '')
    from unnest(p_motivos) with ordinality t(m, n);
$$;

-- funcoes que ja existem, com o item fora do catalogo --------------------------------------------------------------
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
      engraving_source, engraving_technique_group, engraving_reason, engraving_reason_text,
      sourced_item_id, sourced_cost_id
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
      nullif(_item->>'engraving_reason_text',''),
      nullif(_item->>'sourced_item_id','')::uuid,
      nullif(_item->>'sourced_cost_id','')::uuid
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
        engraving_source,engraving_technique_group,engraving_reason,engraving_reason_text,
        sourced_item_id,sourced_cost_id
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
        nullif(_item->>'engraving_reason',''),nullif(_item->>'engraving_reason_text',''),
        nullif(_item->>'sourced_item_id','')::uuid,nullif(_item->>'sourced_cost_id','')::uuid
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
        sourced_item_id=CASE WHEN _item ? 'sourced_item_id' THEN nullif(_item->>'sourced_item_id','')::uuid ELSE sourced_item_id END,
        sourced_cost_id=CASE WHEN _item ? 'sourced_cost_id' THEN nullif(_item->>'sourced_cost_id','')::uuid ELSE sourced_cost_id END,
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

  -- Item fora do catalogo: o preco e conferido por trg_quote_items_fora.
  IF NEW.product_id IS NULL AND NEW.sourced_item_id IS NOT NULL THEN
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
  -- preco calculado e ja conferido: so o desconto pode levar o item para baixo do piso
  if exists (
    select 1
      from public.quote_items i
      join public.quotes q on q.id = i.quote_id
      join public.sourced_items s on s.id = i.sourced_item_id
      join public.sourced_item_costs c on c.id = i.sourced_cost_id
     cross join public.sourced_item_settings cfg
     where i.quote_id = p_quote_id and i.price_status = 'firme'
       and i.unit_price * (1 - greatest(coalesce(q.real_discount_percent, 0), 0) / 100)
         < greatest(c.unit_cost, coalesce((select n.unit_cost from public.sourced_item_costs n
                                            where n.item_id = i.sourced_item_id and n.source = 'compras' and n.informed_at >= c.informed_at
                                            order by n.informed_at desc limit 1), 0))
           * public.fn_item_fora_multiplicador(s.organization_id) * (1 - cfg.floor_discount_percent / 100) - 0.01) then
    v_motivos := v_motivos || 'item_abaixo_do_piso'::text;
  end if;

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
  -- Item fora do catalogo so vira pedido com o custo confirmado por Compras.
  IF EXISTS (SELECT 1 FROM public.quote_items i WHERE i.quote_id = p_quote_id AND i.sourced_item_id IS NOT NULL
               AND public.fn_item_fora_confirmacao(i.id) IS DISTINCT FROM 'confirmado') THEN
    RAISE EXCEPTION 'Compras ainda precisa confirmar o custo de item fora do catálogo.' USING ERRCODE = '23514', HINT = 'item_fora_confirmar';
  END IF;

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
