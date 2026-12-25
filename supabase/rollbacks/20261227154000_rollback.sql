-- Rollback de supabase/migrations/20261227154000_fecha_backups_e_view_do_aviso_supabase.sql
-- Devolve o estado medido antes da migration (grants do banco no snapshot de
-- 2026-12-21 23:35 UTC). ATENÇÃO: reabre as 3 falhas do advisor
-- (rls_disabled_in_public nas duas _bkp_* e auth_users_exposed na view).

do $$
declare
  t text;
begin
  foreach t in array array[
    '_bkp_profiles_org_20261206',
    '_bkp_products_padronizacao_id_20261221'
  ] loop
    if to_regclass(format('public.%I', t)) is null then
      raise notice 'tabela public.% ausente, nada a fazer', t;
      continue;
    end if;
    execute format('alter table public.%I disable row level security', t);
    execute format('grant references, trigger on table public.%I to anon', t);
    execute format('grant select, insert, update, delete, references, trigger on table public.%I to authenticated', t);
  end loop;

  if to_regclass('public.v_system_health_dashboard') is not null then
    grant select on table public.v_system_health_dashboard to authenticated;
  end if;
end $$;
