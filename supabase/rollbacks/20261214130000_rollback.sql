-- Rollback de 20261214130000_gate_views_custo_e_saude.sql
-- Restaura o corpo original das views guardado em public.view_gate_backup.
-- ATENÇÃO: o estado restaurado volta a expor `unit_cost` e as métricas internas
-- para qualquer usuário autenticado. Só use para depurar regressão da UI admin.

do $$
declare
  r record;
  pendentes text;
begin
  for r in
    select b.view_name, b.def_original
      from public.view_gate_backup b
     where b.view_name in ('v_compras_precos_variante', 'v_system_health_dashboard', 'vw_system_health_quick')
     order by b.view_name
  loop
    execute format('create or replace view public.%I as %s', r.view_name, r.def_original);
  end loop;

  select string_agg(b.view_name, ', ' order by b.view_name) into pendentes
    from public.view_gate_backup b
    join pg_class c on c.relname = b.view_name
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where position('is_admin_or_above' in pg_get_viewdef(c.oid, true)) > 0;

  if pendentes is not null then
    raise exception 'rollback incompleto, gate ainda presente em: %', pendentes;
  end if;
end $$;

drop function if exists public.fn_gate_view_admin(text[]);
drop table if exists public.view_gate_backup;