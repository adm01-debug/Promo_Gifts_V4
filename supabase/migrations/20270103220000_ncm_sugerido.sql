-- NCM sugerido para produto ativo sem codigo: a rotina busca no dado do fornecedor e nos produtos irmaos, e um
-- administrador aprova.
--
-- Rollback: supabase/rollbacks/20270103220000_rollback.sql
--
-- Pedido do dono em 27/12/2026. Nada muda em products sozinho. Hoje sao 48 produtos.
-- supplier_products_raw_history fica de fora: cerca de 1 milhao de linhas, sem indice por referencia. Reaplicavel.

create table if not exists public.product_ncm_suggestions (
  product_id    uuid primary key references public.products(id) on delete cascade,
  ncm_code      text not null check (ncm_code ~ '^\d{8}$' and ncm_code !~ '^0+$'),
  origem        text not null,
  apoio         integer not null check (apoio > 0),
  comparados    integer not null check (comparados >= apoio),
  confianca     text not null check (confianca in ('alta', 'conferir')),
  status        text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada', 'sem_efeito')),
  decidido_por  uuid references auth.users(id) on delete set null,
  decidido_em   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.product_ncm_suggestions is
  'NCM sugerido para produto ativo sem codigo. So vale depois que um administrador aprova (fn_decidir_ncm_sugerido).';
alter table public.product_ncm_suggestions enable row level security;
revoke all on public.product_ncm_suggestions from public, anon, authenticated;
grant select on public.product_ncm_suggestions to authenticated;
grant all on public.product_ncm_suggestions to service_role;
drop policy if exists product_ncm_suggestions_gestao_le on public.product_ncm_suggestions;
create policy product_ncm_suggestions_gestao_le on public.product_ncm_suggestions
  for select to authenticated using (public.is_supervisor_or_above((select auth.uid())));

-- Recalcula as pendentes. Nao mexe no que uma pessoa ja decidiu. O delete so tira calculo da propria rotina.
create or replace function public.fn_sugerir_ncm()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_total integer;
begin
  delete from product_ncm_suggestions where status = 'pendente';

  with alvo as materialized (
    select p.id, p.name, p.supplier_id, p.supplier_reference as ref, p.category_id,
           -- "09577NOVO", "BN15P", "O@03012", "13805A": a referência-mãe é o miolo.
           regexp_replace(regexp_replace(upper(p.supplier_reference), '^(O@|P\$)', ''),
                          '(NOVO|CORNOVA|P|A)$', '') as raiz,
           lower(btrim(p.name)) as nome,
           lower(split_part(p.name, ' ', 1) || ' ' || split_part(p.name, ' ', 2)) as p2,
           lower(split_part(p.name, ' ', 1) || ' ' || split_part(p.name, ' ', 2) || ' '
                 || split_part(p.name, ' ', 3)) as p3
    from products p
    where p.is_active and coalesce(p.ncm_code, '') = ''
      and not exists (select 1 from product_ncm_suggestions s
                      where s.product_id = p.id and s.status <> 'pendente')
  ), irmaos as materialized (
    select p.supplier_id, upper(p.supplier_reference) as ref, p.category_id, p.ncm_code as ncm,
           lower(btrim(p.name)) as nome,
           lower(split_part(p.name, ' ', 1) || ' ' || split_part(p.name, ' ', 2)) as p2,
           lower(split_part(p.name, ' ', 1) || ' ' || split_part(p.name, ' ', 2) || ' '
                 || split_part(p.name, ' ', 3)) as p3
    from products p
    where p.ncm_code ~ '^\d{8}$' and p.ncm_code !~ '^0+$'
  ), bruto as (
    -- 1. O que o fornecedor manda hoje. "00000000" é preenchimento, não código.
    --    supplier_products_raw_history fica de fora: ~1 milhão de linhas sem índice por referência.
    select a.id, 1 as nivel, 'dado do fornecedor' as origem, v.ncm
    from alvo a
    cross join lateral (
      select coalesce(r.raw_data ->> 'Ncm', r.raw_data ->> 'ncm', r.raw_data ->> 'Taric',
                      r.raw_data ->> 'ncm_code') as ncm
      from supplier_products_raw r
      where r.supplier_id = a.supplier_id and r.supplier_reference = a.ref
    ) v
    where v.ncm ~ '^\d{8}$' and v.ncm !~ '^0+$'
    -- 2 a 6. Produtos irmãos, do mais parecido para o menos.
    union all
    select a.id, 2, 'mesma referência do fornecedor', i.ncm
    from alvo a join irmaos i on i.supplier_id = a.supplier_id and i.ref = a.raiz
    where length(a.raiz) > 3
    union all
    select a.id, 3, 'mesmo nome e fornecedor', i.ncm
    from alvo a join irmaos i on i.supplier_id = a.supplier_id and i.nome = a.nome
    union all
    select a.id, 4, 'mesma categoria e nome parecido', i.ncm
    from alvo a join irmaos i on i.category_id = a.category_id and i.p3 = a.p3
    union all
    select a.id, 5, 'mesma categoria e tipo de produto', i.ncm
    from alvo a join irmaos i on i.category_id = a.category_id and i.p2 = a.p2
    union all
    select a.id, 6, 'mesmo fornecedor e tipo de produto', i.ncm
    from alvo a join irmaos i on i.supplier_id = a.supplier_id and i.p2 = a.p2
    union all
    select a.id, 7, 'mesma categoria', i.ncm
    from alvo a join irmaos i on i.category_id = a.category_id
  ), contagem as (
    select id, nivel, origem, ncm, count(*)::int as apoio,
           (sum(count(*)) over (partition by id, nivel))::int as comparados,
           row_number() over (partition by id, nivel order by count(*) desc, ncm) as posicao
    from bruto group by id, nivel, origem, ncm
  ), escolhida as (
    select distinct on (id) *,
           case when nivel <= 2 or apoio = comparados and nivel = 3
                  or comparados >= 3 and apoio >= 0.8 * comparados then 'alta' else 'conferir' end as confianca
    from contagem
    where posicao = 1
      -- Só pela categoria, precisa ser maioria: "Outros" junta coisa sem relação.
      and (nivel < 7 or apoio >= 0.5 * comparados)
    order by id,
             -- Primeiro a que tem apoio forte; sem ela, a mais específica, marcada para conferir.
             (nivel <= 2 or (nivel = 3 and apoio = comparados)
              or (comparados >= 3 and apoio >= 0.8 * comparados)) desc,
             nivel
  )
  insert into product_ncm_suggestions (product_id, ncm_code, origem, apoio, comparados, confianca)
  select id, ncm, origem, apoio, comparados, confianca from escolhida
  on conflict (product_id) do nothing;

  -- Gêmeo sem irmão com NCM (ex.: BN15 e BN15P): herda a sugestão do outro, para conferir.
  insert into product_ncm_suggestions (product_id, ncm_code, origem, apoio, comparados, confianca)
  select distinct on (p.id) p.id, x.ncm_code, 'produto de mesmo nome, também sugerido', x.apoio, x.comparados, 'conferir'
  from products p
  join products g on g.supplier_id = p.supplier_id and lower(btrim(g.name)) = lower(btrim(p.name)) and g.id <> p.id
  join product_ncm_suggestions x on x.product_id = g.id and x.status <> 'recusada'
  where p.is_active and coalesce(p.ncm_code, '') = ''
  order by p.id, x.confianca, x.apoio desc
  on conflict (product_id) do nothing;

  select count(*) into v_total from product_ncm_suggestions where status = 'pendente';
  return v_total;
end;
$fn$;
revoke all on function public.fn_sugerir_ncm() from public, anon, authenticated;
grant execute on function public.fn_sugerir_ncm() to service_role;

-- Aprovar grava o NCM no produto, e a gravacao por uma pessoa ja trava o campo contra a coleta (locked_fields).
-- Recusar so registra. Quem decide: administrador.
create or replace function public.fn_decidir_ncm_sugerido(p_product_id uuid, p_aprovar boolean, p_ncm text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_ncm text;
  v_atual text;
  v_status text;
begin
  if v_uid is null or not public.is_admin(v_uid) then
    raise exception 'Só administrador decide o NCM.' using errcode = '42501';
  end if;
  select coalesce(nullif(regexp_replace(p_ncm, '\D', '', 'g'), ''), ncm_code) into v_ncm
    from product_ncm_suggestions where product_id = p_product_id and status = 'pendente' for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'sugestao_nao_encontrada');
  end if;
  v_status := case when p_aprovar then 'aprovada' else 'recusada' end;
  if p_aprovar then
    if not exists (select 1 from ncm_codes where regexp_replace(code, '\D', '', 'g') = v_ncm and coalesce(is_active, true)) then
      return jsonb_build_object('ok', false, 'error', 'ncm_fora_da_lista', 'ncm_code', v_ncm);
    end if;
    -- So preenche vazio: se o fornecedor mandou o codigo nesse meio-tempo, vale o dele e a sugestao perde o efeito.
    select nullif(ncm_code, '') into v_atual from products where id = p_product_id for update;
    if v_atual is null then
      update products set ncm_code = v_ncm where id = p_product_id;
    else
      v_status := 'sem_efeito';
    end if;
  end if;
  update product_ncm_suggestions
     set status = v_status,
         ncm_code = case when v_status = 'aprovada' then v_ncm else ncm_code end,
         decidido_por = v_uid, decidido_em = now(), updated_at = now()
   where product_id = p_product_id;
  return jsonb_build_object('ok', true, 'status', v_status, 'ncm_code', coalesce(v_atual, v_ncm));
end;
$fn$;
revoke all on function public.fn_decidir_ncm_sugerido(uuid, boolean, text) from public, anon;
grant execute on function public.fn_decidir_ncm_sugerido(uuid, boolean, text) to authenticated;
comment on function public.fn_decidir_ncm_sugerido(uuid, boolean, text) is
  'Administrador aprova (grava no produto) ou recusa o NCM sugerido.';

-- Segunda-feira 05h25 de Brasilia: produto novo sem NCM ganha sugestao sozinho.
select cron.schedule('ncm-sugestoes-semanal', '25 8 * * 1', $$select public.fn_sugerir_ncm()$$);
select public.fn_sugerir_ncm();
