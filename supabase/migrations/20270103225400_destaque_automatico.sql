-- Selo "Destaque" escolhido toda madrugada pelo sistema.
--
-- Rollback: supabase/rollbacks/20270103225400_rollback.sql
--
-- Pedido do dono em 27/12/2026. Hoje 2.147 dos 8.147 produtos ativos tem o selo, todos da mesma carga, vencendo em 22/06/2027.
-- A rotina escolhe 200 por procura (orcamento e visita), novidade e estoque, ate 4 por categoria e 35% por fornecedor.
-- O selo vale 3 dias: se a rotina parar, sync-derived-product-flags (02:23) tira o vencido, como ja faz.
-- Quem mexe no selo pela tela do produto manda: o que a pessoa liga fica fixo (ate a data escolhida, se houver) e o que ela desliga
-- nao volta sozinho. So selo: nenhum produto e desativado nem some do site. A lista de hoje fica guardada. Reaplicavel.

create table if not exists public.product_highlight_overrides (
  product_id  uuid primary key references public.products(id) on delete cascade,
  mode        text not null check (mode in ('fixar', 'bloquear', 'automatico')),
  valid_until timestamptz,
  updated_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now()
);
comment on table public.product_highlight_overrides is
  'Excecao ao selo Destaque automatico: fixar, bloquear ou devolver ao automatico. Preenchida quando alguem muda o selo na tela do produto.';
alter table public.product_highlight_overrides enable row level security;
revoke all on public.product_highlight_overrides from public, anon, authenticated, service_role;
grant select, insert, update on public.product_highlight_overrides to authenticated;
grant select on public.product_highlight_overrides to service_role;
drop policy if exists product_highlight_overrides_admin on public.product_highlight_overrides;
create policy product_highlight_overrides_admin on public.product_highlight_overrides for all to authenticated
  using (public.is_admin_or_above((select auth.uid()))) with check (public.is_admin_or_above((select auth.uid())));

-- a lista da carga antiga, para voltar se preciso
create table if not exists ops.destaques_antes_do_automatico as
  select id as product_id, is_featured_expires_at, now() as guardado_em from public.products where is_featured;
revoke all on ops.destaques_antes_do_automatico from public, anon, authenticated;

create or replace function public.fn_products_selo_pela_tela()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  -- So escolha de pessoa na tela do produto: a rotina e as cargas rodam sem auth.uid(), e a planilha nao manda a data. A tela liga
  -- com data e desliga sem data. Mudar so a data vale quando ela passa do prazo que a rotina da.
  if auth.uid() is not null and new.is_featured = (new.is_featured_expires_at is not null)
     and (old.is_featured is distinct from new.is_featured or new.is_featured_expires_at > now() + interval '4 days') then
    insert into product_highlight_overrides (product_id, mode, valid_until, updated_by, updated_at)
    values (new.id, case when new.is_featured then 'fixar' else 'bloquear' end,
            new.is_featured_expires_at, auth.uid(), now())
    on conflict (product_id) do update
      set mode = excluded.mode, valid_until = excluded.valid_until, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  return null;
end;
$$;
revoke all on function public.fn_products_selo_pela_tela() from public, anon, authenticated;
drop trigger if exists trg_products_selo_pela_tela on public.products;
create trigger trg_products_selo_pela_tela after update of is_featured, is_featured_expires_at on public.products
  for each row when (old.is_featured is distinct from new.is_featured
                     or (new.is_featured and old.is_featured_expires_at is distinct from new.is_featured_expires_at))
  execute function public.fn_products_selo_pela_tela();

create or replace function public.fn_escolher_destaques(p_limite integer default 200, p_por_categoria integer default 4, p_estoque_minimo integer default 300)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_ids uuid[];
  v_total integer;
  v_entrou integer;
  v_saiu integer;
begin
  if p_limite not between 1 and 1000 or p_por_categoria < 1 or p_estoque_minimo < 1 then
    raise exception 'parametros invalidos' using errcode = '22023';
  end if;

  with vistos as (
    select v.product_id, count(*) as n from product_views v where v.created_at > now() - interval '90 days' group by 1
  ), orcados as (
    select i.product_id, count(distinct i.quote_id) as n from quote_items i
     where i.product_id is not null and i.created_at > now() - interval '180 days' group by 1
  ), pontos as (
    select p.id, p.supplier_id, p.category_id, p.stock_quantity,
           least(coalesce(o.n, 0) * 10, 50)            -- procura real pesa mais
         + least(coalesce(v.n, 0) * 2, 20)
         + case when p.is_bestseller then 10 else 0 end
         + case when p.is_new then 15 else 0 end
         + case when p.stock_quantity >= 5000 then 20 when p.stock_quantity >= 1000 then 15 else 8 end
         + case when p.ai_description is not null then 5 else 0 end
         -- quem ja esta leva 3 pontos, para a vitrine nao trocar toda noite
         + case when p.is_featured and p.is_featured_expires_at < now() + interval '4 days' then 3 else 0 end as pts
      from products p
      left join vistos v on v.product_id = p.id
      left join orcados o on o.product_id = p.id
      left join product_highlight_overrides x on x.product_id = p.id and (x.valid_until is null or x.valid_until > now())
     where p.is_active and p.is_deleted is not true and p.sale_price > 0 and p.primary_image_url is not null
       and p.stock_quantity >= p_estoque_minimo and coalesce(x.mode, 'automatico') = 'automatico'
  ), cat as (
    select *, row_number() over (partition by category_id order by pts desc, stock_quantity desc, id) as rc from pontos
  ), forn as (
    select *, row_number() over (partition by supplier_id order by pts desc, rc, stock_quantity desc, id) as rf from cat where rc <= p_por_categoria
  ), fixos as (
    select x.product_id as id from product_highlight_overrides x join products p on p.id = x.product_id
     where x.mode = 'fixar' and (x.valid_until is null or x.valid_until > now()) and p.is_active and p.is_deleted is not true
  ), livres as (
    select id from forn where rf <= greatest(1, ceil(p_limite * 0.35)::integer) order by pts desc, rc, stock_quantity desc, id
     limit greatest(0, p_limite - (select count(*) from fixos))
  )
  select array_agg(id), count(*) into v_ids, v_total from (select id from fixos union select id from livres) t;

  -- GUARD: escolha vazia ou pela metade e dado de origem com problema; ficam os selos de ontem.
  if v_total < p_limite / 2 then
    update products set is_featured_expires_at = now() + interval '3 days'
     where is_featured and is_featured_expires_at < now() + interval '2 days';
    return jsonb_build_object('ok', false, 'motivo', 'poucos produtos elegiveis', 'escolhidos', v_total);
  end if;

  -- selo nao muda nome, categoria nem material: dispensa as automacoes do cadastro, produto a produto
  perform set_config('app.bulk_import_mode', 'true', true);
  update products p set is_featured = false, is_featured_expires_at = null
   where p.is_featured and p.id <> all (v_ids);
  get diagnostics v_saiu = row_count;
  update products p set is_featured = true, is_featured_expires_at = now() + interval '3 days'
   where p.id = any (v_ids) and p.is_featured is not true;
  get diagnostics v_entrou = row_count;
  -- renova quem continua. O fixado com data ou sem prazo guarda o seu
  update products p set is_featured_expires_at = now() + interval '3 days'
   where p.id = any (v_ids) and p.is_featured and p.is_featured_expires_at not between now() + interval '60 hours' and now() + interval '3 days'
     and not exists (select 1 from product_highlight_overrides x where x.product_id = p.id and x.mode = 'fixar');
  perform set_config('app.bulk_import_mode', 'false', true);
  return jsonb_build_object('ok', true, 'escolhidos', v_total, 'entraram', v_entrou, 'sairam', v_saiu);
end;
$$;
revoke all on function public.fn_escolher_destaques(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.fn_escolher_destaques(integer, integer, integer) to service_role;

-- antes da rotina que tira o vencido (02:23)
select cron.alter_job(cron.schedule('escolher-destaques', '13 2 * * *',
  $cmd$select public.fn_cron_safe_run(20270103225400::bigint, 'select public.fn_escolher_destaques();', 110000, 'escolher-destaques');$cmd$), active := true);
