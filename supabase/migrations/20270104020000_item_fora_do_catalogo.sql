-- Item fora do catalogo: o vendedor poe no orcamento um item que nao existe no catalogo,
-- informa o fornecedor e (quando liberado) o custo. O banco decide o preco de venda e nunca
-- devolve o custo para o vendedor.
--
-- Rollback: supabase/rollbacks/20270104020000_rollback.sql
--
-- A tela e a lib ja existem (src/lib/sourced-item, src/components/quotes/sourced-item,
-- src/components/admin/sourced-item) e chamam estas tabelas e funcoes. Sem elas o botao
-- "item fora do catalogo" nao abre.
--
-- Decisoes de negocio que esta migration materializa:
--   * Quem informa custo e Compras, OU o vendedor liberado em sourced_item_cost_sellers
--     (ou todo vendedor, quando sourced_item_settings.cost_entry = 'todos'). Ver fn_pode_informar_custo.
--   * Sem custo informado o item entra como "valor em confirmacao" (price_status = 'a_confirmar')
--     e nao bloqueia o orcamento, mas o total ao cliente aparece sem ele.
--   * Foto do orcamento do fornecedor e obrigatoria quando a soma dos itens sem foto passa de
--     sourced_item_settings.photo_above.
--   * Sem produtos parecidos suficientes para comparar (min_similar), ou valor muito fora da
--     faixa dos parecidos, o item pede a foto.
--   * Cotacao vence em cost_valid_days: vencida, precisa ser confirmada de novo.
--   * Nada e excluido: cotacao e pedido guardam revisao.

-- ---------------------------------------------------------------------------
-- Parametros (uma linha so)
-- ---------------------------------------------------------------------------
create table if not exists public.sourced_item_settings ( -- soft-delete-exempt: tabela de parametro com uma unica linha (`singleton`); so UPDATE do valor vigente.
  id                       uuid primary key default gen_random_uuid(),
  singleton                boolean not null default true unique check (singleton),
  cost_entry               text not null default 'liberados' check (cost_entry in ('liberados', 'todos')),
  photo_above              numeric(14,2) not null default 2000 check (photo_above >= 0),
  min_similar              integer not null default 3 check (min_similar >= 0),
  cost_valid_days          integer not null default 30 check (cost_valid_days between 1 and 365),
  confirm_tolerance_percent numeric(6,2) not null default 5 check (confirm_tolerance_percent between 0 and 100),
  floor_discount_percent   numeric(6,2) not null default 10 check (floor_discount_percent between 0 and 100),
  purchase_hours           integer not null default 24 check (purchase_hours between 1 and 200),
  updated_by               uuid references public.profiles(user_id) on delete set null,
  updated_at               timestamptz not null default now()
);

comment on table public.sourced_item_settings is
  'Regras do item fora do catalogo (linha unica). So administrador altera.';
comment on column public.sourced_item_settings.cost_entry is
  'liberados = so quem esta em sourced_item_cost_sellers informa custo; todos = qualquer vendedor.';
comment on column public.sourced_item_settings.photo_above is
  'Acima deste total em itens sem foto do orcamento, a foto passa a ser obrigatoria.';

insert into public.sourced_item_settings (singleton) values (true)
on conflict (singleton) do nothing;

-- ---------------------------------------------------------------------------
-- Quem pode informar custo
-- ---------------------------------------------------------------------------
create table if not exists public.sourced_item_cost_sellers ( -- soft-delete-exempt: tirar a liberacao grava allowed = false; a linha nunca e apagada.
  user_id    uuid primary key references public.profiles(user_id) on delete cascade,
  allowed    boolean not null default false,
  updated_by uuid references public.profiles(user_id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

comment on table public.sourced_item_cost_sellers is
  'Vendedores liberados a informar o custo do item fora do catalogo.';

-- ---------------------------------------------------------------------------
-- O item fora do catalogo
-- ---------------------------------------------------------------------------
create table if not exists public.sourced_items ( -- soft-delete-exempt: o item citado numa proposta nao pode desaparecer; desativa-se por is_active.
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid,
  name                text not null check (length(btrim(name)) > 0),
  normalized_name     text not null,
  category_id         uuid,
  catalog_product_id  uuid references public.products(id) on delete set null,
  crm_supplier_id     uuid,
  supplier_name       text,
  photo_path          text,
  note                text,
  created_by          uuid references public.profiles(user_id) on delete set null,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table public.sourced_items is
  'Itens que nao existem no catalogo e entram no orcamento por pedido de cotacao.';

create index if not exists sourced_items_nome on public.sourced_items (normalized_name);
create index if not exists sourced_items_catalogo on public.sourced_items (catalog_product_id);

-- ---------------------------------------------------------------------------
-- A cotacao (custo do fornecedor). Uma por item; a atual e a mais recente.
-- ---------------------------------------------------------------------------
create table if not exists public.sourced_item_costs ( -- soft-delete-exempt: a cotacao que virou proposta nao pode sumir; a nova entra como outra linha.
  id                  uuid primary key default gen_random_uuid(),
  sourced_item_id     uuid not null references public.sourced_items(id) on delete cascade,
  source              text not null check (source in ('compras', 'vendedor')),
  quantity            integer not null check (quantity >= 1),
  entered_cost        numeric(14,4) not null check (entered_cost > 0),
  unit                text not null check (unit in ('peca', 'duzia', 'cento', 'milheiro', 'lote')),
  pieces_per_unit     integer not null default 1 check (pieces_per_unit >= 1),
  unit_cost           numeric(14,4) not null check (unit_cost > 0),
  crm_supplier_id     uuid,
  supplier_name       text,
  photo_path          text,
  engraving_included  boolean not null default false,
  freight_included    boolean not null default false,
  ipi_included        boolean not null default false,
  note                text,
  valid_until         date,
  informed_by         uuid references public.profiles(user_id) on delete set null,
  informed_at         timestamptz not null default now(),
  created_at          timestamptz not null default now()
);

comment on table public.sourced_item_costs is
  'Cotacao do fornecedor para o item fora do catalogo. unit_cost e o custo por peca ja na unidade base.';
comment on column public.sourced_item_costs.entered_cost is
  'Valor como foi informado (por duzia, por cento...). unit_cost e o valor por peca.';

create index if not exists sourced_item_costs_item on public.sourced_item_costs (sourced_item_id, informed_at desc);

-- ---------------------------------------------------------------------------
-- Pedidos de cotacao (Compras)
-- ---------------------------------------------------------------------------
create table if not exists public.sourced_item_requests ( -- soft-delete-exempt: o pedido e historico de Compras; cancelar muda o status, nao apaga.
  id            uuid primary key default gen_random_uuid(),
  quote_item_id uuid not null references public.quote_items(id) on delete cascade,
  revision      integer not null default 1 check (revision >= 1),
  status        text not null default 'aberta'
    check (status in ('aberta', 'cancelada', 'respondida', 'sem_fornecedor')),
  quantity      integer not null check (quantity >= 1),
  crm_supplier_id uuid,
  supplier_name text,
  reason        text,
  respond_by    timestamptz,
  requested_by  uuid references public.profiles(user_id) on delete set null,
  answered_by   uuid references public.profiles(user_id) on delete set null,
  answered_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (quote_item_id, revision)
);

comment on table public.sourced_item_requests is
  'Pedido do vendedor para Compras cotar o item fora do catalogo. Cada pedido novo sobe a revisao.';

create index if not exists sourced_item_requests_item on public.sourced_item_requests (quote_item_id, revision desc);
create index if not exists sourced_item_requests_abertas on public.sourced_item_requests (status, respond_by)
  where status = 'aberta';

-- ---------------------------------------------------------------------------
-- Colunas do item cotado no orcamento
-- ---------------------------------------------------------------------------
alter table public.quote_items
  add column if not exists sourced_item_id uuid references public.sourced_items(id) on delete set null,
  add column if not exists sourced_cost_id uuid references public.sourced_item_costs(id) on delete set null,
  add column if not exists price_status    text
    check (price_status is null or price_status in ('a_confirmar', 'firme'));

comment on column public.quote_items.price_status is
  'a_confirmar = ainda nao ha valor firme do fornecedor; firme = o banco ja liberou o preco.';

-- A chave da tela do administrador: automatico, livre ou pede_aprovacao.
alter table public.quote_commercial_rules
  add column if not exists manual_item_mode text not null default 'automatico'
    check (manual_item_mode in ('automatico', 'livre', 'pede_aprovacao'));

comment on column public.quote_commercial_rules.manual_item_mode is
  'automatico = item fora do catalogo so sai com preco firme; livre = vendedor poe o preco; pede_aprovacao = passa pela gestao.';

-- ---------------------------------------------------------------------------
-- Nome normalizado (comparacao de parecidos)
-- ---------------------------------------------------------------------------
create or replace function public.fn_sourced_normalize(_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
           lower(translate(coalesce(_texto, ''),
             'áàâãäéèêëíìîïóòôõöúùûüçñ',
             'aaaaaeeeeiiiiooooouuuucn')),
           '[^a-z0-9]+', ' ', 'g'));
$$;
revoke all on function public.fn_sourced_normalize(text) from public, anon;
grant execute on function public.fn_sourced_normalize(text) to authenticated, service_role;

create or replace function public.fn_sourced_item_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.normalized_name := public.fn_sourced_normalize(new.name);
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.fn_sourced_item_stamp() from public, anon, authenticated;

drop trigger if exists trg_sourced_item_stamp on public.sourced_items;
create trigger trg_sourced_item_stamp
  before insert or update on public.sourced_items
  for each row execute function public.fn_sourced_item_stamp();
-- ---------------------------------------------------------------------------
-- fn_pode_informar_custo: quem pode digitar o custo
-- ---------------------------------------------------------------------------
create or replace function public.fn_pode_informar_custo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when public.is_supervisor_or_above(auth.uid()) then true
    else (
      coalesce((select s.cost_entry from public.sourced_item_settings s where s.singleton), 'liberados') = 'todos'
      or coalesce((select c.allowed from public.sourced_item_cost_sellers c where c.user_id = auth.uid()), false)
    )
  end;
$$;

comment on function public.fn_pode_informar_custo() is
  'true = quem chamou pode informar o custo do item fora do catalogo (Compras/gestao, liberado, ou todos).';

revoke all on function public.fn_pode_informar_custo() from public, anon;
grant execute on function public.fn_pode_informar_custo() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- fn_catalogo_parecidos: com o que comparar o item
-- ---------------------------------------------------------------------------
create or replace function public.fn_catalogo_parecidos(
  p_nome text,
  p_limite integer default 6
)
returns table (
  product_id      uuid,
  name            text,
  sku             text,
  sale_price      numeric,
  image_url       text,
  stock_quantity  numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with alvo as (
    select public.fn_sourced_normalize(p_nome) as chave
  ),
  termos as (
    select unnest(string_to_array(chave, ' ')) as termo from alvo where chave <> ''
  )
  select p.id,
         p.name,
         p.sku,
         p.sale_price,
         coalesce(p.primary_image_url, p.og_image_url),
         p.stock_quantity
    from public.products p, alvo
   where p.is_active
     and p.sale_price is not null
     and alvo.chave <> ''
     and exists (
       select 1 from termos t
        where length(t.termo) >= 3
          and public.fn_sourced_normalize(p.name) like '%' || t.termo || '%'
     )
   order by (
     select count(*) from termos t
      where length(t.termo) >= 3
        and public.fn_sourced_normalize(p.name) like '%' || t.termo || '%'
   ) desc, p.sale_price
   limit greatest(coalesce(p_limite, 6), 1);
$$;

comment on function public.fn_catalogo_parecidos(text, integer) is
  'Produtos do catalogo com nome parecido; serve de faixa de preco para o item fora do catalogo.';

revoke all on function public.fn_catalogo_parecidos(text, integer) from public, anon;
grant execute on function public.fn_catalogo_parecidos(text, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- fn_item_fora_salvar: cria/localiza o item e devolve o que o vendedor pode ver
-- ---------------------------------------------------------------------------
drop function if exists public.fn_item_fora_salvar(jsonb);

create or replace function public.fn_item_fora_salvar(p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg           public.sourced_item_settings%rowtype;
  v_modo          text;
  v_item_id       uuid;
  v_custo_id      uuid;
  v_nome          text;
  v_qtd           integer;
  v_pode          boolean;
  v_custo         numeric;
  v_unidade       text;
  v_por_unidade   integer;
  v_custo_peca    numeric;
  v_tem_foto      boolean;
  v_status        text;
  v_preco         numeric;
  v_motivo        text;
  v_pede_foto     boolean := false;
  v_foto_repetida boolean := false;
  v_parecidos     integer;
  v_faixa_de      numeric;
  v_faixa_ate     numeric;
  v_sem_foto      numeric;
begin
  select * into v_cfg from public.sourced_item_settings where singleton;
  if not found then
    insert into public.sourced_item_settings (singleton) values (true)
    on conflict (singleton) do nothing;
    select * into v_cfg from public.sourced_item_settings where singleton;
  end if;

  v_modo := coalesce((
    select r.manual_item_mode from public.quote_commercial_rules r where r.singleton
  ), 'automatico');
  if v_modo = 'livre' then
    raise exception 'item_fora_desligado' using errcode = '22023',
      hint = 'O item fora do catalogo esta desligado. Fale com o administrador.';
  end if;

  v_nome := btrim(coalesce(p_dados->>'name', ''));
  v_qtd  := greatest(coalesce((p_dados->>'quantity')::integer, 1), 1);
  if v_nome = '' then
    raise exception 'item_fora' using errcode = '22023',
      hint = 'Os dados do item nao conferem (nome vazio). Remova a linha e adicione o item de novo.';
  end if;

  v_pode := public.fn_pode_informar_custo();

  -- Reaproveita o mesmo item ja cadastrado; sem isso cada orcamento criaria um clone.
  select i.id, i.photo_path into v_item_id, v_tem_foto
    from public.sourced_items i
   where i.normalized_name = public.fn_sourced_normalize(v_nome)
     and i.is_active
     and (p_dados->>'organization_id' is null
          or i.organization_id = (p_dados->>'organization_id')::uuid)
   order by i.created_at
   limit 1;

  if v_item_id is null then
    insert into public.sourced_items (
      organization_id, name, normalized_name, category_id, catalog_product_id,
      crm_supplier_id, supplier_name, photo_path, note, created_by
    ) values (
      nullif(p_dados->>'organization_id', '')::uuid,
      v_nome,
      public.fn_sourced_normalize(v_nome),
      nullif(p_dados->>'category_id', '')::uuid,
      nullif(p_dados->>'catalog_product_id', '')::uuid,
      nullif(p_dados->>'crm_supplier_id', '')::uuid,
      nullif(p_dados->>'supplier_name', ''),
      nullif(p_dados->>'photo_path', ''),
      nullif(p_dados->>'note', ''),
      auth.uid()
    )
    returning id, photo_path is not null into v_item_id, v_tem_foto;
  else
    update public.sourced_items i
       set crm_supplier_id = coalesce(nullif(p_dados->>'crm_supplier_id', '')::uuid, i.crm_supplier_id),
           supplier_name   = coalesce(nullif(p_dados->>'supplier_name', ''), i.supplier_name),
           photo_path      = coalesce(nullif(p_dados->>'photo_path', ''), i.photo_path),
           note            = coalesce(nullif(p_dados->>'note', ''), i.note)
     where i.id = v_item_id;
    v_tem_foto := v_tem_foto or nullif(p_dados->>'photo_path', '') is not null;
  end if;

  -- Custo so entra quando quem chamou esta liberado; fora disso e ignorado, nunca recusado
  -- (o vendedor comum manda a tela inteira e nao pode ser penalizado por isso).
  if v_pode and (p_dados ? 'cost') and (p_dados->>'cost') is not null then
    v_custo := nullif(p_dados->'cost'->>'cost', '')::numeric;
    v_unidade := coalesce(nullif(p_dados->'cost'->>'unit', ''), 'peca');
    v_por_unidade := greatest(coalesce(nullif(p_dados->'cost'->>'pieces_per_unit', '')::integer, 1), 1);
    if v_custo is null or v_custo <= 0 then
      raise exception 'item_fora_custo_invalido' using errcode = '22023',
        hint = 'Informe um valor maior que zero, so com numeros.';
    end if;
    if v_unidade not in ('peca', 'duzia', 'cento', 'milheiro', 'lote') then
      v_unidade := 'peca';
    end if;
    -- duzia/cento/milheiro trazem o tamanho proprio da unidade
    if v_unidade = 'duzia' then v_por_unidade := 12;
    elsif v_unidade = 'cento' then v_por_unidade := 100;
    elsif v_unidade = 'milheiro' then v_por_unidade := 1000;
    end if;
    v_custo_peca := round(v_custo / v_por_unidade, 4);

    insert into public.sourced_item_costs (
      sourced_item_id, source, quantity, entered_cost, unit, pieces_per_unit, unit_cost,
      crm_supplier_id, supplier_name, photo_path, engraving_included, freight_included,
      ipi_included, note, valid_until, informed_by
    ) values (
      v_item_id,
      case when public.is_supervisor_or_above(auth.uid()) then 'compras' else 'vendedor' end,
      v_qtd, v_custo, v_unidade, v_por_unidade, v_custo_peca,
      nullif(p_dados->>'crm_supplier_id', '')::uuid,
      nullif(p_dados->>'supplier_name', ''),
      nullif(p_dados->>'photo_path', ''),
      coalesce((p_dados->'cost'->>'engraving_included')::boolean, false),
      coalesce((p_dados->'cost'->>'freight_included')::boolean, false),
      coalesce((p_dados->'cost'->>'ipi_included')::boolean, false),
      nullif(p_dados->>'note', ''),
      current_date + coalesce(v_cfg.cost_valid_days, 30),
      auth.uid()
    )
    returning id into v_custo_id;
  else
    -- Sem custo novo: reaproveita a ultima cotacao valida do item.
    select c.id, c.unit_cost into v_custo_id, v_custo_peca
      from public.sourced_item_costs c
     where c.sourced_item_id = v_item_id
       and (c.valid_until is null or c.valid_until >= current_date)
     order by c.informed_at desc
     limit 1;
  end if;

  -- Foto: quantos itens parecidos existem para comparar.
  select count(*) into v_parecidos from public.fn_catalogo_parecidos(v_nome, greatest(coalesce(v_cfg.min_similar, 3), 1));

  v_status := 'a_confirmar';
  v_preco  := null;
  if v_custo_id is not null then
    -- Folga de confirmacao de Compras e piso de desconto sao regras de aprovacao: nao mudam
    -- o preco firme, entram como aviso na gestao. O preco de venda e o da tabela da Promo.
    v_status := 'firme';
    v_preco  := v_custo_peca;
  else
    v_motivo := 'sem_custo';
  end if;

  -- Comparaveis: faixa de venda dos parecidos (so para quem pode ver custo).
  select min(x.sale_price), max(x.sale_price)
    into v_faixa_de, v_faixa_ate
    from public.fn_catalogo_parecidos(v_nome, 6) x;

  -- Foto do orcamento do fornecedor: obrigatoria quando o total sem foto passa do limite,
  -- ou quando ha poucos parecidos para comparar.
  select coalesce(sum(qi.unit_price * qi.quantity), 0) into v_sem_foto
    from public.quote_items qi
   where qi.sourced_item_id is not null
     and qi.price_status = 'a_confirmar'
     and not exists (
       select 1 from public.sourced_items si where si.id = qi.sourced_item_id and si.photo_path is not null
     );

  if not v_tem_foto then
    if v_sem_foto + coalesce(v_custo_peca, 0) * v_qtd > coalesce(v_cfg.photo_above, 2000) then
      v_pede_foto := true;
      if v_custo_id is not null then
        v_status := 'a_confirmar';
        v_preco  := null;
        v_motivo := 'valor_alto';
      end if;
    elsif v_parecidos < coalesce(v_cfg.min_similar, 3) then
      v_pede_foto := true;
      if v_custo_id is not null then
        v_status := 'a_confirmar';
        v_preco  := null;
        v_motivo := 'poucos_parecidos';
      end if;
    end if;
  end if;

  -- Foto ja usada em outro item: nao bloqueia, a gestao e avisada.
  if nullif(p_dados->>'photo_path', '') is not null then
    select exists (
      select 1 from public.sourced_item_costs c
       where c.photo_path = p_dados->>'photo_path'
         and c.sourced_item_id <> v_item_id
    ) into v_foto_repetida;
  end if;

  return jsonb_build_object(
    'sourced_item_id', v_item_id,
    'sourced_cost_id', v_custo_id,
    'name', v_nome,
    'price_status', v_status,
    'unit_price', case when v_status = 'firme' then v_preco else null end,
    'motivo', v_motivo,
    'pede_foto', v_pede_foto,
    'faixa_de_venda', case when v_faixa_de is not null and v_faixa_ate is not null
      then jsonb_build_object('de', v_faixa_de, 'ate', v_faixa_ate) else null end,
    'foto_repetida', v_foto_repetida
  );
end;
$$;

comment on function public.fn_item_fora_salvar(jsonb) is
  'Cria/localiza o item fora do catalogo, registra a cotacao quando quem chamou esta liberado e devolve o que o vendedor pode ver (nunca o custo).';

revoke all on function public.fn_item_fora_salvar(jsonb) from public, anon;
grant execute on function public.fn_item_fora_salvar(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- fn_item_fora_pedir_cotacao: o vendedor pede a Compras
-- ---------------------------------------------------------------------------
create or replace function public.fn_item_fora_pedir_cotacao(
  p_quote_item_id uuid,
  p_dados jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item   public.quote_items%rowtype;
  v_rev    integer;
  v_cfg    public.sourced_item_settings%rowtype;
  v_id     uuid;
begin
  if auth.uid() is null then
    raise exception 'item_fora' using errcode = '42501';
  end if;

  select * into v_item from public.quote_items where id = p_quote_item_id;
  if not found then
    raise exception 'item_fora' using errcode = '22023',
      hint = 'Os dados do item nao conferem. Remova a linha e adicione o item de novo.';
  end if;
  if v_item.sourced_item_id is null then
    raise exception 'item_fora' using errcode = '22023',
      hint = 'Esta linha nao e um item fora do catalogo.';
  end if;

  select coalesce(max(r.revision), 0) + 1 into v_rev
    from public.sourced_item_requests r where r.quote_item_id = p_quote_item_id;

  select * into v_cfg from public.sourced_item_settings where singleton;

  insert into public.sourced_item_requests (
    quote_item_id, revision, status, quantity, crm_supplier_id, supplier_name, reason,
    respond_by, requested_by
  ) values (
    p_quote_item_id, v_rev, 'aberta', greatest(coalesce(v_item.quantity, 1), 1),
    nullif(p_dados->>'crm_supplier_id', '')::uuid,
    nullif(p_dados->>'supplier_name', ''),
    nullif(p_dados->>'note', ''),
    now() + make_interval(hours => coalesce(v_cfg.purchase_hours, 24)),
    auth.uid()
  )
  returning id into v_id;

  update public.sourced_items set is_active = true where id = v_item.sourced_item_id;

  return jsonb_build_object('id', v_id, 'revision', v_rev, 'status', 'aberta');
end;
$$;

comment on function public.fn_item_fora_pedir_cotacao(uuid, jsonb) is
  'Abre (ou reabre) o pedido para Compras cotar o item fora do catalogo. Cada pedido sobe a revisao.';

revoke all on function public.fn_item_fora_pedir_cotacao(uuid, jsonb) from public, anon;
grant execute on function public.fn_item_fora_pedir_cotacao(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RLS e permissoes
-- ---------------------------------------------------------------------------
alter table public.sourced_item_settings enable row level security;
alter table public.sourced_item_cost_sellers enable row level security;
alter table public.sourced_items enable row level security;
alter table public.sourced_item_costs enable row level security;
alter table public.sourced_item_requests enable row level security;

revoke all on public.sourced_item_settings from public, anon, authenticated;
grant select on public.sourced_item_settings to authenticated;
grant update (cost_entry, photo_above, min_similar, cost_valid_days, confirm_tolerance_percent,
              floor_discount_percent, purchase_hours, updated_by)
  on public.sourced_item_settings to authenticated;
grant all on public.sourced_item_settings to service_role;

revoke all on public.sourced_item_cost_sellers from public, anon, authenticated;
grant select, insert, update on public.sourced_item_cost_sellers to authenticated;
grant all on public.sourced_item_cost_sellers to service_role;

revoke all on public.sourced_items from public, anon, authenticated;
grant select, insert, update on public.sourced_items to authenticated;
grant all on public.sourced_items to service_role;

revoke all on public.sourced_item_costs from public, anon, authenticated;
grant select on public.sourced_item_costs to authenticated;
grant insert on public.sourced_item_costs to authenticated;
grant all on public.sourced_item_costs to service_role;

revoke all on public.sourced_item_requests from public, anon, authenticated;
grant select, insert, update on public.sourced_item_requests to authenticated;
grant all on public.sourced_item_requests to service_role;

drop policy if exists sourced_item_settings_select on public.sourced_item_settings;
create policy sourced_item_settings_select on public.sourced_item_settings
  for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists sourced_item_settings_update on public.sourced_item_settings;
create policy sourced_item_settings_update on public.sourced_item_settings
  for update to authenticated
  using (public.is_admin((select auth.uid())))
  with check (public.is_admin((select auth.uid())));

drop policy if exists sourced_item_cost_sellers_select on public.sourced_item_cost_sellers;
create policy sourced_item_cost_sellers_select on public.sourced_item_cost_sellers
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin((select auth.uid())));

drop policy if exists sourced_item_cost_sellers_insert on public.sourced_item_cost_sellers;
create policy sourced_item_cost_sellers_insert on public.sourced_item_cost_sellers
  for insert to authenticated with check (public.is_admin((select auth.uid())));

drop policy if exists sourced_item_cost_sellers_update on public.sourced_item_cost_sellers;
create policy sourced_item_cost_sellers_update on public.sourced_item_cost_sellers
  for update to authenticated
  using (public.is_admin((select auth.uid())))
  with check (public.is_admin((select auth.uid())));

drop policy if exists sourced_items_select on public.sourced_items;
create policy sourced_items_select on public.sourced_items
  for select to authenticated using ((select auth.uid()) is not null);

drop policy if exists sourced_items_insert on public.sourced_items;
create policy sourced_items_insert on public.sourced_items
  for insert to authenticated with check ((select auth.uid()) is not null);

drop policy if exists sourced_items_update on public.sourced_items;
create policy sourced_items_update on public.sourced_items
  for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

-- O custo: quem informou e a gestao; mais ninguem le a linha inteira.
drop policy if exists sourced_item_costs_select on public.sourced_item_costs;
create policy sourced_item_costs_select on public.sourced_item_costs
  for select to authenticated
  using (
    informed_by = (select auth.uid())
    or public.is_supervisor_or_above((select auth.uid()))
  );

drop policy if exists sourced_item_costs_insert on public.sourced_item_costs;
create policy sourced_item_costs_insert on public.sourced_item_costs
  for insert to authenticated with check (public.fn_pode_informar_custo());

drop policy if exists sourced_item_requests_select on public.sourced_item_requests;
create policy sourced_item_requests_select on public.sourced_item_requests
  for select to authenticated
  using (requested_by = (select auth.uid()) or public.is_supervisor_or_above((select auth.uid())));

drop policy if exists sourced_item_requests_insert on public.sourced_item_requests;
create policy sourced_item_requests_insert on public.sourced_item_requests
  for insert to authenticated with check ((select auth.uid()) is not null);

drop policy if exists sourced_item_requests_update on public.sourced_item_requests;
create policy sourced_item_requests_update on public.sourced_item_requests
  for update to authenticated
  using (public.is_supervisor_or_above((select auth.uid())))
  with check (public.is_supervisor_or_above((select auth.uid())));
-- ---------------------------------------------------------------------------
-- Pasta da foto do orcamento do fornecedor (PHOTO_BUCKET em src/lib/sourced-item/api.ts)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cotacoes-de-item',
  'cotacoes-de-item',
  false,
  10485760,
  array['application/pdf', 'image/heic', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists cotacoes_de_item_insert on storage.objects;
create policy cotacoes_de_item_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'cotacoes-de-item'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists cotacoes_de_item_select on storage.objects;
create policy cotacoes_de_item_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'cotacoes-de-item'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_supervisor_or_above((select auth.uid()))
    )
  );