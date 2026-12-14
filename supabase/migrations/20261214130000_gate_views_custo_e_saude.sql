-- Gate de acesso nas views que expõem dado interno (custo de compra e saúde do sistema).
--
-- Causa medida em produção (2026-12-14): `v_compras_precos_variante`,
-- `v_system_health_dashboard` e `vw_system_health_quick` rodam com privilégios do
-- owner e têm SELECT para `authenticated`. Qualquer usuário logado — inclusive sem
-- role nenhuma — lê `unit_cost` do catálogo de compras e 34 métricas internas
-- (total de usuários, total de orçamentos, tamanho do banco). As telas que consomem
-- esses dados são administrativas (`src/hooks/admin/useCostPriceFreshness.ts`,
-- `CostPriceFreshnessPanel`); `v_system_health_dashboard` e `vw_system_health_quick`
-- não têm consumidor no app nem cron.
--
-- Correção: filtro por role dentro da própria view (mesmo padrão de
-- `v_integration_credentials_metadata`), preservando `auth.uid() IS NULL` para
-- cron/service_role. Os corpos originais ficam guardados em `view_gate_backup`
-- para o rollback. Idempotente: view já filtrada é ignorada.

-- soft-delete-exempt: registro interno append-only (backup da definicao de view para rollback do gate) - nunca excluido, sem exclusao logica
create table if not exists public.view_gate_backup (
  view_name text primary key,
  def_original text not null,
  gate_applied_at timestamptz not null default now()
);

alter table public.view_gate_backup enable row level security;
alter table public.view_gate_backup force row level security;
revoke all on public.view_gate_backup from anon, authenticated;
grant select on public.view_gate_backup to service_role;

comment on table public.view_gate_backup is
  'Corpo original das views antes do gate por role. Usado por supabase/rollbacks/20261214130000_rollback.sql.';

create or replace function public.fn_gate_view_admin(_views text[])
returns text
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  r record;
  v_def text;
  aplicadas text[] := '{}';
begin
  for r in
    select c.oid, c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'v'
       and c.relname = any (_views)
     order by c.relname
  loop
    -- pg_get_viewdef termina com ';'; sem removê-lo o corpo não pode ser usado
    -- como subquery em CREATE OR REPLACE VIEW.
    v_def := regexp_replace(pg_get_viewdef(r.oid, true), '[\s;]+$', '');

    if position('is_admin_or_above' in v_def) > 0 then
      continue;
    end if;

    insert into public.view_gate_backup (view_name, def_original)
    values (r.relname, v_def)
    on conflict (view_name) do nothing;

    execute format(
      'create or replace view public.%I as select * from (%s) as _orig where auth.uid() is null or public.is_admin_or_above(auth.uid())',
      r.relname, v_def
    );
    aplicadas := aplicadas || r.relname;
  end loop;

  return coalesce(array_to_string(aplicadas, ', '), '');
end;
$$;

comment on function public.fn_gate_view_admin(text[]) is
  'Aplica filtro is_admin_or_above nas views informadas e guarda o corpo original. Idempotente.';

revoke all on function public.fn_gate_view_admin(text[]) from public, anon, authenticated;
grant execute on function public.fn_gate_view_admin(text[]) to service_role;

select public.fn_gate_view_admin(array[
  'v_compras_precos_variante',
  'v_system_health_dashboard',
  'vw_system_health_quick'
]) as views_gateadas;

-- Falha a migration se alguma view alvo ficou sem o gate.
do $$
declare
  pendentes text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into pendentes
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'v'
     and c.relname in ('v_compras_precos_variante', 'v_system_health_dashboard', 'vw_system_health_quick')
     and position('is_admin_or_above' in pg_get_viewdef(c.oid, true)) = 0;

  if pendentes is not null then
    raise exception 'gate nao aplicado nas views: %', pendentes;
  end if;
end $$;