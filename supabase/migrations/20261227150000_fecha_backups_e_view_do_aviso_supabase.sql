-- Fecha as 3 falhas do aviso semanal de segurança do Supabase de 2026-12-15
-- (dados de 12/12) no projeto doufsxqlfjyuvxuezpln. Medidas de novo pelo
-- advisor de segurança em 2026-12-22 00:26 UTC:
--   rls_disabled_in_public -> public._bkp_profiles_org_20261206
--                             public._bkp_products_padronizacao_id_20261221
--   auth_users_exposed     -> public.v_system_health_dashboard
--                             (exposed_to: authenticated)
--
-- Causa
--   As duas _bkp_* nasceram sem RLS (20261206111500 e 20261221090000) e
--   herdaram o grant padrão do schema: authenticated tem SELECT, INSERT,
--   UPDATE e DELETE; anon só REFERENCES e TRIGGER (grants do banco no
--   snapshot de 2026-12-21 23:35 UTC, branch contexto,
--   docs/contexto/supabase/grants.md). Qualquer usuário logado lê, altera e
--   apaga as cópias que os rollbacks dessas duas migrations usam.
--   v_system_health_dashboard roda como owner, lê count(*) de auth.users e
--   tem SELECT para authenticated. O filtro is_admin_or_above da
--   20261214130000 já limita as linhas a admin, mas o lint
--   0002_auth_users_exposed mede o grant, não o filtro.
--
-- Correção
--   _bkp_*: RLS ligada sem policy e REVOKE de PUBLIC, anon e authenticated.
--     Sem FORCE: o owner continua lendo as cópias nos rollbacks
--     20261206111500 e 20261221090000. service_role não muda.
--   View: REVOKE de PUBLIC, anon e authenticated. Nenhuma tela, edge function
--     ou cron lê a view (na main só src/integrations/supabase/types.ts a
--     cita; no banco só fn_anon_access_audit, que confere privilégio pelo
--     nome e não lê a view). owner e service_role não mudam.
--
-- Idempotente. Objeto ausente vira NOTICE, não erro.
-- Rollback: supabase/rollbacks/20261227150000_rollback.sql

-- 1) Cópias de rollback: RLS ligada e nenhum privilégio para cliente.
--    O grant de service_role (usado pelos rollbacks) fica na
--    20261227090000_linter_views_e_backups.sql, que trata as duas tabelas.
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
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;

-- 2) View de saúde: sai do alcance de quem entra pela API.
do $$
begin
  if to_regclass('public.v_system_health_dashboard') is null then
    raise notice 'view public.v_system_health_dashboard ausente, nada a fazer';
  else
    revoke all on table public.v_system_health_dashboard from public, anon, authenticated;
  end if;
end $$;

-- 3) Falha a migration se o estado esperado não ficou de pé.
do $$
declare
  r record;
  priv text;
begin
  for r in
    select c.oid, c.relname, c.relkind, c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname in (
         '_bkp_profiles_org_20261206',
         '_bkp_products_padronizacao_id_20261221',
         'v_system_health_dashboard')
  loop
    if r.relkind = 'r' and not r.relrowsecurity then
      raise exception 'RLS ficou desligada em public.%', r.relname;
    end if;
    foreach priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      if has_table_privilege('anon', r.oid, priv)
         or has_table_privilege('authenticated', r.oid, priv) then
        raise exception 'public.% ficou com % para anon ou authenticated', r.relname, priv;
      end if;
    end loop;
  end loop;
end $$;
