-- Preco sem referencia pede aprovacao: item digitado a mao ou escrito diferente do catalogo, gravacao de graca, fora
-- da tabela oficial ou abaixo do menor preco dela.
--
-- Rollback: supabase/rollbacks/20270103214000_rollback.sql
--
-- Tres chaves em quote_commercial_rules, que a gestao liga na tela de regras: item a mao (manual_item_mode), nome ou codigo
-- diferente do catalogo (catalog_name_mode) e gravacao (engraving_price_mode). As tres nascem em 'livre': aplicar nao muda
-- nada ate alguem ligar. Rascunho e sempre livre; a regra vale ao finalizar.
-- O que passou na conferencia fica guardado (quote_price_checks): mudanca de nome no catalogo ou de preco na tabela nao
-- trava orcamento ja finalizado. O que a gestao finalizou tambem dispensa a conferencia do desconto, para o vendedor
-- responsavel conseguir anotar e enviar.
-- So pede de novo o que muda preco, quantidade, produto, tecnica, tamanho da gravacao, desconto ou cliente. Texto livre
-- (observacao, descricao, local, contato) nao pede.
-- Usa o caminho de aprovacao que ja existe (discount_approval_requests), agora com o motivo gravado no pedido.
-- A gravacao e reconhecida pela area do produto (technique_id = print_area_techniques.id), e nao mais so pelo texto
-- da observacao: se o valor bate com a tabela oficial, passa sem pedir nada, venha da tela, do simulador, do modelo ou
-- do kit. Produto sem area cadastrada segue; so pede quando o valor fica abaixo do menor preco da tabela para a mesma
-- tecnica (ou do menor preco geral, se a tecnica nao estiver na tabela). Quem e da gestao finaliza direto.
-- Nome ou codigo diferente do catalogo pede aprovacao, e fn_quote_itens_a_conferir mostra os dois lado a lado. Diferenca
-- so de maiuscula, acento ou espaco nao conta.
-- A impressao do orcamento passa a ser um json inteiro, com o nome do item (que e o produto, no item a mao), a tecnica e
-- o tamanho da gravacao. Desconto, limite e motivos do pedido sao preenchidos pelo servidor.
-- Tambem: pedido aberto nao se resolve trocando o vendedor; o coordenador e avisado do pedido; so se pede aprovacao do
-- proprio orcamento; e a quantidade minima vale para item marcado como parte de kit.
-- Depende de 20270103100100, 20270103205600 e 20270103213000. Nao muda dado. Reaplicavel.

do $$
begin
  if to_regclass('public.quote_commercial_rules') is null or to_regprocedure('public.is_gestao_comercial()') is null then
    raise exception 'aplique antes a 20270103100100 e a 20270103205600';
  end if;
end $$;

do $$
declare c text;
begin
  foreach c in array array['manual_item_mode', 'catalog_name_mode', 'engraving_price_mode'] loop
    execute format('alter table public.quote_commercial_rules add column if not exists %I text not null default %L', c, 'livre');
    execute format('alter table public.quote_commercial_rules drop constraint if exists %I', 'quote_commercial_rules_' || c || '_check');
    execute format('alter table public.quote_commercial_rules add constraint %I check (%I in (%L, %L))',
                   'quote_commercial_rules_' || c || '_check', c, 'livre', 'pede_aprovacao');
  end loop;
end $$;
grant update (manual_item_mode, catalog_name_mode, engraving_price_mode) on public.quote_commercial_rules to authenticated;
comment on column public.quote_commercial_rules.manual_item_mode is 'Item digitado a mao: livre, ou pede_aprovacao para finalizar.';
comment on column public.quote_commercial_rules.catalog_name_mode is
  'Item do catalogo com nome ou codigo diferente: livre, ou pede_aprovacao para finalizar.';
comment on column public.quote_commercial_rules.engraving_price_mode is
  'Gravacao de graca, fora da tabela ou abaixo do menor preco dela: livre, ou pede_aprovacao para finalizar.';

-- impressao do conteudo que ja passou na conferencia ao finalizar; so o servidor le e grava
create table if not exists public.quote_price_checks (
  quote_id      uuid primary key references public.quotes(id) on delete cascade,
  snapshot_hash text not null,
  by_management boolean not null default false,
  checked_at    timestamptz not null default now()
);
comment on table public.quote_price_checks is 'Conteudo do orcamento que ja passou na conferencia de preco ao finalizar.';
alter table public.quote_price_checks enable row level security;
revoke all on public.quote_price_checks from public, anon, authenticated;
grant all on public.quote_price_checks to service_role;

create or replace function public.fn_quote_marcar_conferido(p_quote_id uuid, p_snapshot text, p_gestao boolean)
returns void
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.quote_price_checks as c (quote_id, snapshot_hash, by_management) values (p_quote_id, p_snapshot, p_gestao)
  on conflict (quote_id) do update
     set snapshot_hash = excluded.snapshot_hash, by_management = excluded.by_management, checked_at = now()
   where c.snapshot_hash is distinct from excluded.snapshot_hash or (excluded.by_management and not c.by_management);
$$;
revoke all on function public.fn_quote_marcar_conferido(uuid, text, boolean) from public, anon, authenticated;

alter table public.discount_approval_requests add column if not exists reasons text[] not null default '{}';
comment on column public.discount_approval_requests.reasons is
  'Por que o pedido existe, alem do desconto: item_manual, item_diferente_do_catalogo, gravacao_sem_custo, gravacao_fora_da_tabela, gravacao_abaixo_da_tabela.';

create or replace function public.fn_quote_motivos_texto(p_motivos text[])
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(string_agg(case m when 'item_manual' then 'item digitado à mão'
                                    when 'item_diferente_do_catalogo' then 'nome ou código diferente do catálogo'
                                    when 'gravacao_abaixo_da_tabela' then 'gravação abaixo do menor preço da tabela'
                                    when 'gravacao_sem_custo' then 'gravação sem custo'
                                    when 'gravacao_fora_da_tabela' then 'gravação fora da tabela oficial'
                                    else m end, ', ' order by n), '')
    from unnest(p_motivos) with ordinality t(m, n);
$$;

create or replace function public.fn_texto_sem_enfeite(p_texto text)
returns text
language sql
stable
set search_path = pg_catalog, pg_temp
as $$
  select regexp_replace(lower(extensions.unaccent(coalesce(p_texto, ''))), '\s+', '', 'g');
$$;
revoke all on function public.fn_texto_sem_enfeite(text) from public, anon;
grant execute on function public.fn_texto_sem_enfeite(text) to authenticated, service_role;

-- itens sem produto do catalogo, ou com nome ou codigo que nao e o dele (nem de uma variacao dele)
create or replace function public.fn_quote_itens_fora_do_catalogo(p_quote_id uuid)
returns table (item_id uuid, nome_escrito text, codigo_escrito text, nome_catalogo text, codigo_catalogo text)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select i.id, i.product_name::text, nullif(btrim(i.product_sku), '')::text, p.name::text, coalesce(p.sku, p.sku_promo)::text
    from public.quote_items i
    left join public.products p on p.id = i.product_id
   where i.quote_id = p_quote_id
     and (i.product_id is null
          or public.fn_texto_sem_enfeite(i.product_name) <> public.fn_texto_sem_enfeite(p.name)
          or (public.fn_texto_sem_enfeite(i.product_sku) not in (
                '', public.fn_texto_sem_enfeite(p.sku), public.fn_texto_sem_enfeite(p.sku_promo),
                public.fn_texto_sem_enfeite(p.promo_code), public.fn_texto_sem_enfeite(p.supplier_reference))
              and not exists (
                select 1 from public.product_variants v
                 where v.product_id = p.id
                   and public.fn_texto_sem_enfeite(i.product_sku) in (
                     public.fn_texto_sem_enfeite(v.sku), public.fn_texto_sem_enfeite(v.sku_promo),
                     public.fn_texto_sem_enfeite(v.promo_code), public.fn_texto_sem_enfeite(v.supplier_sku)))));
$$;
revoke all on function public.fn_quote_itens_fora_do_catalogo(uuid) from public, anon, authenticated;

create or replace function public.fn_quote_itens_a_conferir(p_quote_id uuid)
returns table (item_id uuid, nome_escrito text, codigo_escrito text, nome_catalogo text, codigo_catalogo text)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if auth.uid() is null or not (public.can_access_quote(p_quote_id) or public.coordenador_ve_orcamento(p_quote_id)) then
    raise exception 'Orçamento não encontrado ou fora do seu acesso.' using errcode = '42501';
  end if;
  return query select * from public.fn_quote_itens_fora_do_catalogo(p_quote_id);
end;
$$;
revoke all on function public.fn_quote_itens_a_conferir(uuid) from public, anon;
grant execute on function public.fn_quote_itens_a_conferir(uuid) to authenticated;
comment on function public.fn_quote_itens_a_conferir(uuid) is
  'Itens a mao ou escritos diferente do catalogo, lado a lado com o catalogo, para quem aprova.';

-- menor valor por peca que a tabela oficial cobra pela tecnica; sem a tecnica na tabela, o menor de todos
create or replace function public.fn_menor_preco_de_gravacao(p_tecnica text, p_observacao text)
returns numeric
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with precos as (
    select greatest(f.preco_unitario * (1 + coalesce(t.markup_percent, 0) / 100), coalesce(t.preco_minimo_unitario, 0)) as preco,
           (n.tecnica <> '' and n.tecnica in (
              regexp_replace(public.fn_texto_sem_enfeite(t.nome), '[^a-z0-9]', '', 'g'),
              regexp_replace(public.fn_texto_sem_enfeite(t.nome_grupo), '[^a-z0-9]', '', 'g'),
              regexp_replace(public.fn_texto_sem_enfeite(t.grupo_tecnica), '[^a-z0-9]', '', 'g')))
             or (t.codigo_tabela <> '' and coalesce(p_observacao, '') like '%' || t.codigo_tabela || '%') as da_tecnica
      from public.tabela_preco_gravacao_oficial t
      join public.tabela_preco_gravacao_oficial_faixa f on f.tabela_preco_gravacao_id = t.id
     cross join (select regexp_replace(public.fn_texto_sem_enfeite(p_tecnica), '[^a-z0-9]', '', 'g') as tecnica) n
     where t.ativo and f.preco_unitario > 0
  )
  select coalesce(min(preco) filter (where da_tecnica), min(preco)) from precos;
$$;
revoke all on function public.fn_menor_preco_de_gravacao(text, text) from public, anon, authenticated;

create or replace function public.fn_quote_motivos_de_aprovacao(p_quote_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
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
  if v_regras.engraving_price_mode is distinct from 'pede_aprovacao' then
    return (select coalesce(array_agg(distinct m order by m), '{}') from unnest(v_motivos) m);
  end if;

  for r in
    select i.product_id, i.quantity, p.technique_id, p.technique_name, p.notes, p.location_code, p.colors_count,
           p.width_cm, p.height_cm, round(coalesce(p.total_cost, 0), 2) as total
      from public.quote_items i
      join public.quote_item_personalizations p on p.quote_item_id = i.id
     where i.quote_id = p_quote_id and i.product_id is not null
  loop
    if r.total <= 0 then
      v_motivos := v_motivos || 'gravacao_sem_custo'::text;
      continue;
    end if;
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
$$;
revoke all on function public.fn_quote_motivos_de_aprovacao(uuid) from public, anon, authenticated;
revoke all on function public.fn_quote_motivos_texto(text[]) from public, anon;
grant execute on function public.fn_quote_motivos_texto(text[]) to authenticated, service_role;

create or replace function public.fn_dar_motivos()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  new.reasons := public.fn_quote_motivos_de_aprovacao(new.quote_id);
  -- quem decide le o que o servidor calculou, nao o que veio no pedido
  select greatest(coalesce(q.real_discount_percent, 0), 0), coalesce(l.max_discount_percent, 0)
    into new.requested_discount_percent, new.max_allowed_percent
    from public.quotes q
    left join public.seller_discount_limits l on l.user_id = coalesce(q.seller_id, q.created_by)
   where q.id = new.quote_id;
  -- por fora da tela so entra pedido que tem o que decidir
  if auth.uid() is not null and cardinality(new.reasons) = 0
     and new.requested_discount_percent <= least(new.max_allowed_percent,
           coalesce(public.quote_discount_approval_threshold(new.seller_id), new.max_allowed_percent)) then
    raise exception 'Este orçamento não precisa de aprovação.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_dar_motivos() from public, anon, authenticated;
drop trigger if exists trg_dar_motivos on public.discount_approval_requests;
create trigger trg_dar_motivos before insert on public.discount_approval_requests
  for each row execute function public.fn_dar_motivos();

drop policy if exists dar_insert_scope on public.discount_approval_requests;
create policy dar_insert_scope on public.discount_approval_requests for insert to authenticated
  with check (seller_id = (select auth.uid()) and exists (
    select 1 from public.quotes q
     where q.id = quote_id and (q.seller_id = (select auth.uid()) or q.created_by = (select auth.uid()))));

CREATE OR REPLACE FUNCTION public.compute_quote_snapshot_hash(_quote_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  -- json inteiro: texto digitado num campo nao se passa por outro campo
  SELECT encode(extensions.digest(jsonb_build_object(
    'orcamento', (SELECT jsonb_build_array(q.client_id, CASE WHEN q.client_id IS NULL THEN q.client_name END,
                         coalesce(q.subtotal, 0), coalesce(q.discount_percent, 0), coalesce(q.discount_amount, 0),
                         coalesce(q.negotiation_markup_percent, 0), coalesce(q.total, 0))
                    FROM public.quotes q WHERE q.id = _quote_id),
    'itens', (SELECT jsonb_agg(x.j ORDER BY x.j::text) FROM (
                SELECT jsonb_build_array(qi.product_id, qi.product_variant_id, qi.product_name, coalesce(qi.product_sku, ''),
                         qi.quantity, qi.unit_price, coalesce(qi.subtotal, 0),
                         (SELECT jsonb_agg(g.j ORDER BY g.j::text) FROM (
                            SELECT jsonb_build_array(p.technique_id, coalesce(p.technique_name, ''), p.colors_count, p.positions_count,
                                     p.width_cm, p.height_cm, p.personalized_quantity, coalesce(p.total_cost, 0)) AS j
                              FROM public.quote_item_personalizations p WHERE p.quote_item_id = qi.id) g)) AS j
                  FROM public.quote_items qi WHERE qi.quote_id = _quote_id) x)
  )::text, 'sha1'), 'hex');
$function$;

CREATE OR REPLACE FUNCTION public.assert_quote_discount_integrity(_quote_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _approval_above numeric;
  _q public.quotes;
  _owner_id uuid;
  _max_allowed numeric;
  _snapshot text;
  _motivos text[] := '{}';
  _excede boolean := false;
BEGIN
  SELECT * INTO _q FROM public.quotes WHERE id = _quote_id;
  IF NOT FOUND OR _q.status IN ('expired', 'cancelled', 'rejected', 'converted') THEN
    RETURN;
  END IF;
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_setting('app.write_source', true) = 'cron_expire'
     OR auth.uid() IS NULL THEN
    RETURN;
  END IF;

  _snapshot := public.compute_quote_snapshot_hash(_quote_id);

  -- Pedido aberto sobre este mesmo conteudo so anda depois da decisao, seja quem for o vendedor agora.
  IF _q.status NOT IN ('draft', 'pending_approval') AND EXISTS (
    SELECT 1 FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'pending' AND dar.quote_snapshot_hash = _snapshot
  ) THEN
    RAISE EXCEPTION 'Este orçamento tem pedido de aprovação aguardando decisão.'
      USING ERRCODE = '23514', HINT = 'pedido_pendente';
  END IF;

  -- Finalizado pela gestao vale como conferido.
  IF _q.status NOT IN ('draft', 'pending_approval') THEN
    IF public.is_supervisor_or_above(auth.uid()) THEN
      PERFORM public.fn_quote_marcar_conferido(_quote_id, _snapshot, true);
    ELSIF EXISTS (
      SELECT 1 FROM public.quote_price_checks c
      WHERE c.quote_id = _quote_id AND c.snapshot_hash = _snapshot AND c.by_management
    ) THEN
      RETURN;
    END IF;
  END IF;

  -- Quem e da gestao finaliza direto. Vendedor segue a regra mesmo que o orcamento esteja no nome de um gestor.
  _owner_id := COALESCE(_q.seller_id, _q.created_by);
  IF _owner_id IS NULL OR public.is_supervisor_or_above(_owner_id) THEN
    IF _owner_id IS NULL OR public.is_supervisor_or_above(auth.uid()) THEN
      RETURN;
    END IF;
    _owner_id := auth.uid();
  END IF;

  IF COALESCE(_q.real_discount_percent, 0) > 0 THEN
    SELECT max_discount_percent INTO _max_allowed
    FROM public.seller_discount_limits
    WHERE user_id = _owner_id;

    IF _max_allowed IS NULL THEN
      RAISE EXCEPTION 'Vendedor sem limite de desconto cadastrado.' USING ERRCODE = '23514';
    END IF;
    -- P0 #56: dentro de max_discount_percent mas acima da alçada -> exige aprovação.
    _approval_above := public.quote_discount_approval_threshold(_owner_id);
    _excede := _q.real_discount_percent > _max_allowed
      OR (_approval_above IS NOT NULL AND _q.real_discount_percent > _approval_above);
  END IF;

  -- O mesmo conteudo nao e conferido duas vezes: catalogo e tabela mudam depois de finalizado.
  IF _q.status <> 'draft' AND NOT public.is_supervisor_or_above(auth.uid()) AND NOT EXISTS (
    SELECT 1 FROM public.quote_price_checks c WHERE c.quote_id = _quote_id AND c.snapshot_hash = _snapshot
  ) THEN
    _motivos := public.fn_quote_motivos_de_aprovacao(_quote_id);
  END IF;
  IF NOT _excede AND cardinality(_motivos) = 0 THEN
    IF _q.status NOT IN ('draft', 'pending_approval') THEN
      PERFORM public.fn_quote_marcar_conferido(_quote_id, _snapshot, false);
    END IF;
    RETURN;
  END IF;

  IF _q.status = 'pending_approval' THEN
    IF EXISTS (
      SELECT 1 FROM public.discount_approval_requests dar
      WHERE dar.quote_id = _quote_id AND dar.status = 'pending'
        AND dar.requested_discount_percent >= COALESCE(_q.real_discount_percent, 0)
        AND dar.quote_snapshot_hash = _snapshot
    ) THEN
      RETURN;
    END IF;
    RAISE EXCEPTION 'Orçamento pending_approval não possui solicitação pendente para o snapshot final.'
      USING ERRCODE = '23514';
  END IF;

  IF _q.status = 'draft' AND EXISTS (
    SELECT 1 FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'rejected'
      AND dar.quote_snapshot_hash = _snapshot
  ) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'approved'
      AND (dar.valid_until IS NULL OR dar.valid_until > now())
      AND dar.requested_discount_percent >= COALESCE(_q.real_discount_percent, 0)
      AND dar.quote_snapshot_hash = _snapshot
  ) THEN
    PERFORM public.fn_quote_marcar_conferido(_quote_id, _snapshot, false);
    RETURN;
  END IF;

  IF cardinality(_motivos) > 0 THEN
    RAISE EXCEPTION 'Este orçamento precisa de aprovação do Coordenador Comercial: %.',
      public.fn_quote_motivos_texto(_motivos)
      USING ERRCODE = '23514', HINT = 'precisa_aprovacao';
  END IF;
  RAISE EXCEPTION 'Snapshot final do orçamento não possui aprovação de desconto válida.'
    USING ERRCODE = '23514';
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_discount_approval_transactional(_quote_id uuid, _seller_notes text DEFAULT NULL::text)
 RETURNS discount_approval_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _approval_above numeric;
  _uid uuid := auth.uid();
  _responsible_id uuid;
  _q public.quotes;
  _max_allowed numeric;
  _snapshot text;
  _existing public.discount_approval_requests;
  _result public.discount_approval_requests;
  _motivos text[];
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _q FROM public.quotes WHERE id = _quote_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orçamento não encontrado.' USING ERRCODE = 'P0002';
  END IF;
  IF _q.seller_id IS DISTINCT FROM _uid AND _q.created_by IS DISTINCT FROM _uid THEN
    RAISE EXCEPTION 'Somente o vendedor responsável ou criador pode solicitar aprovação.'
      USING ERRCODE = '42501';
  END IF;
  IF _q.status NOT IN ('draft', 'pending', 'pending_approval') THEN
    RAISE EXCEPTION 'Status do orçamento não permite solicitar aprovação: %', _q.status
      USING ERRCODE = '23514';
  END IF;

  _responsible_id := COALESCE(_q.seller_id, _q.created_by);
  IF _responsible_id IS NULL THEN
    RAISE EXCEPTION 'Orçamento sem vendedor responsável.' USING ERRCODE = '23514';
  END IF;
  SELECT max_discount_percent INTO _max_allowed
  FROM public.seller_discount_limits WHERE user_id = _responsible_id;
  IF _max_allowed IS NULL THEN
    RAISE EXCEPTION 'Vendedor responsável sem limite de desconto cadastrado.'
      USING ERRCODE = '23514';
  END IF;
  _motivos := public.fn_quote_motivos_de_aprovacao(_quote_id);
  -- P0 #56: também precisa abrir solicitação quem passou da alçada separada.
  _approval_above := public.quote_discount_approval_threshold(_responsible_id);
  IF COALESCE(_q.real_discount_percent, 0) <= _max_allowed
     AND (_approval_above IS NULL OR COALESCE(_q.real_discount_percent, 0) <= _approval_above)
     AND cardinality(_motivos) = 0 THEN
    RAISE EXCEPTION 'Este orçamento não precisa de aprovação.'
      USING ERRCODE = '23514';
  END IF;

  _snapshot := public.compute_quote_snapshot_hash(_quote_id);

  SELECT * INTO _existing
  FROM public.discount_approval_requests dar
  WHERE dar.quote_id = _quote_id
    AND dar.status = 'approved'
    AND (dar.valid_until IS NULL OR dar.valid_until > now())
    AND dar.requested_discount_percent >= COALESCE(_q.real_discount_percent, 0)
    AND dar.quote_snapshot_hash = _snapshot
  ORDER BY dar.responded_at DESC NULLS LAST, dar.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.quotes SET status = 'pending'
    WHERE id = _quote_id AND status <> 'pending';
    _result := _existing;
  ELSE
    SELECT * INTO _existing
    FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'pending'
    ORDER BY dar.created_at DESC LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      IF _existing.quote_snapshot_hash IS DISTINCT FROM _snapshot
         OR _existing.requested_discount_percent < COALESCE(_q.real_discount_percent, 0)
         OR _existing.seller_id IS DISTINCT FROM _responsible_id THEN
        RAISE EXCEPTION 'Já existe solicitação pendente para outro snapshot/percentual/vendedor.'
          USING ERRCODE = '23505';
      END IF;
      UPDATE public.quotes SET status = 'pending_approval'
      WHERE id = _quote_id AND status <> 'pending_approval';
      _result := _existing;
    ELSE
      INSERT INTO public.discount_approval_requests (
        quote_id, seller_id, requested_discount_percent, max_allowed_percent,
        status, seller_notes, quote_snapshot_hash
      ) VALUES (
        _quote_id, _responsible_id, greatest(COALESCE(_q.real_discount_percent, 0), 0), _max_allowed,
        'pending', NULLIF(btrim(_seller_notes), ''), _snapshot
      ) RETURNING * INTO _result;

      UPDATE public.quotes SET status = 'pending_approval' WHERE id = _quote_id;

      INSERT INTO public.quote_history (
        quote_id, user_id, action, description, field_changed, new_value, metadata
      ) VALUES (
        _quote_id, _uid, 'discount_approval_requested',
        format('Solicitação de desconto real %s%% (limite %s%%)',
          _q.real_discount_percent, _max_allowed)
          || CASE WHEN cardinality(_motivos) > 0 THEN '; ' || public.fn_quote_motivos_texto(_motivos) ELSE '' END,
        'discount', _q.real_discount_percent::text || '%',
        jsonb_build_object(
          'request_id', _result.id,
          'seller_id', _responsible_id,
          'requested_by', _uid,
          'seller_notes', NULLIF(btrim(_seller_notes), ''),
          'apparent_discount_percent', _q.discount_percent,
          'real_discount_percent', _q.real_discount_percent,
          'negotiation_markup_percent', COALESCE(_q.negotiation_markup_percent, 0),
          'max_allowed_percent', _max_allowed,
          'quote_snapshot_hash', _snapshot
        )
      );
    END IF;
  END IF;

  IF COALESCE(_q.negotiation_markup_percent, 0) > 0 THEN
    INSERT INTO public.admin_audit_log (
      user_id, action, resource_type, resource_id, request_id, source, status, details
    )
    SELECT
      _uid,
      'quote_negotiation_markup_applied',
      'quote',
      _quote_id::text,
      _result.id::text,
      'request_discount_approval_transactional',
      'success',
      jsonb_build_object(
        'approval_request_id', _result.id,
        'seller_id', _responsible_id,
        'requested_by', _uid,
        'negotiation_markup_percent', _q.negotiation_markup_percent,
        'apparent_discount_percent', _q.discount_percent,
        'real_discount_percent', _q.real_discount_percent,
        'max_allowed_percent', _max_allowed,
        'context', 'discount_approval_request'
      )
    WHERE NOT EXISTS (
      SELECT 1 FROM public.admin_audit_log aal
      WHERE aal.action = 'quote_negotiation_markup_applied'
        AND aal.resource_type = 'quote'
        AND aal.resource_id = _quote_id::text
        AND aal.details->>'context' = 'discount_approval_request'
        AND (
          aal.request_id = _result.id::text
          OR aal.details->>'approval_request_id' = _result.id::text
        )
    );
  END IF;

  RETURN _result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_discount_approval_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE seller_name TEXT; quote_num TEXT; admin_user RECORD; pedido TEXT; so_motivo BOOLEAN;
BEGIN
  -- pedido sem desconto acima do limite: o aviso fala do motivo, nao de "0%"
  so_motivo := cardinality(NEW.reasons) > 0 AND NEW.requested_discount_percent <= NEW.max_allowed_percent;
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    SELECT full_name INTO seller_name FROM public.profiles WHERE user_id = NEW.seller_id;
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    pedido := CASE WHEN NEW.requested_discount_percent > NEW.max_allowed_percent
        THEN NEW.requested_discount_percent || '% de desconto (limite: ' || NEW.max_allowed_percent || '%)' END;
    pedido := concat_ws('; ', pedido, nullif(public.fn_quote_motivos_texto(NEW.reasons), ''));
    -- quem decide tem de saber: gestao e coordenador da empresa, menos quem pediu
    FOR admin_user IN
      SELECT ur.user_id, bool_or(ur.role::text <> 'coordenador') AS gestao
        FROM public.user_roles ur
        JOIN public.user_organizations uo ON uo.user_id = ur.user_id
        JOIN public.quotes q ON q.id = NEW.quote_id AND q.organization_id = uo.organization_id
       WHERE ur.role::text IN ('admin', 'manager', 'supervisor', 'coordenador') AND ur.user_id <> NEW.seller_id
       GROUP BY ur.user_id
    LOOP
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (admin_user.user_id, 'Orçamento aguardando a sua aprovação',
        COALESCE(seller_name, 'Vendedor') || ' pediu aprovação no orçamento ' || COALESCE(quote_num, '') || ': ' || coalesce(pedido, 'desconto') || '.',
        'warning', 'quotes',
        CASE WHEN admin_user.gestao THEN '/admin/usuarios?tab=discounts&request=' ELSE '/admin/aprovacoes-desconto?request=' END || NEW.id::text,
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num, 'seller_id', NEW.seller_id, 'requested_pct', NEW.requested_discount_percent, 'max_pct', NEW.max_allowed_percent));
    END LOOP;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    IF NEW.status = 'approved' THEN
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, CASE WHEN so_motivo THEN 'Pedido aprovado!' ELSE 'Desconto aprovado!' END,
        CASE WHEN so_motivo THEN 'Seu pedido (' || public.fn_quote_motivos_texto(NEW.reasons) || ')' ELSE 'Seu desconto de ' || NEW.requested_discount_percent || '%' END || ' no orcamento ' || COALESCE(quote_num, '') || ' foi aprovado.',
        'success', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    ELSE
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, CASE WHEN so_motivo THEN 'Pedido recusado' ELSE 'Desconto recusado' END,
        CASE WHEN so_motivo THEN 'Seu pedido (' || public.fn_quote_motivos_texto(NEW.reasons) || ')' ELSE 'Seu desconto de ' || NEW.requested_discount_percent || '%' END || ' no orcamento ' || COALESCE(quote_num, '') || ' foi recusado.' || COALESCE(' Motivo: ' || NEW.admin_notes, ''),
        'warning', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    END IF;
  END IF;
  -- Expiracao (cron): o vendedor precisa saber que perdeu a solicitacao/aprovacao.
  IF TG_OP = 'UPDATE' AND NEW.status = 'expired' AND OLD.status IS DISTINCT FROM 'expired' THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
    VALUES (NEW.seller_id, 'Pedido de desconto expirou',
      CASE
        WHEN OLD.status = 'approved' THEN
          'A aprovacao ' || CASE WHEN so_motivo THEN 'do pedido' ELSE 'de ' || NEW.requested_discount_percent || '%' END || ' no orcamento ' || COALESCE(quote_num, '') || ' venceu em ' || to_char(COALESCE(NEW.valid_until, now()), 'DD/MM/YYYY') || '. Solicite novamente se ainda precisar.'
        ELSE
          'Seu pedido ' || CASE WHEN so_motivo THEN '' ELSE 'de ' || NEW.requested_discount_percent || '% ' END || 'no orcamento ' || COALESCE(quote_num, '') || ' expirou sem resposta do supervisor. Solicite novamente.'
      END,
      'warning', 'quotes', '/orcamentos',
      jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num,
                         'status_anterior', OLD.status, 'valid_until', NEW.valid_until));
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quote_items_assert_moq()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_min_qty integer;
BEGIN
  -- Kit: o mínimo vale para cada linha, como em create_kit_quote_transactional; só a caixa fica de fora.
  IF NEW.kit_group_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.products p WHERE p.id = NEW.product_id AND p.product_type = 'packaging'
  ) THEN
    RETURN NEW;
  END IF;

  -- Item manual/sem produto de catálogo: nada a validar.
  IF NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT v.effective_min_quantity INTO v_min_qty
  FROM public.vw_products_min_quantity v
  WHERE v.id = NEW.product_id;

  IF COALESCE(v_min_qty, 1) > 1 AND NEW.quantity < v_min_qty THEN
    RAISE EXCEPTION
      'Quantidade % abaixo da quantidade mínima de venda (%) para este produto.',
      NEW.quantity, v_min_qty
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;
