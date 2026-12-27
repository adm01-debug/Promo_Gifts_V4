-- ============================================================
--  Supabase Linter Gate — fecha os ERROR de `rls_disabled_in_public`
--  (2 tabelas de backup) e devolve `security_invoker=on` a
--  `vw_products_min_quantity`. Medido em 2026-12-21 em doufsxqlfjyuvxuezpln.
--
--  O que foi medido antes de mexer:
--   - REST com a chave pública (anon): 401 permission denied em
--     v_system_health_dashboard, vw_system_health_quick, vw_rupture_*,
--     vw_ai_enrichment_status e nas duas _bkp_*; 200 só nas views públicas
--     por contrato (v_products_min_price, v_site_price_bands,
--     v_site_product_techniques). Nenhum anon lê os objetos internos.
--   - `vw_products_min_quantity`: a auditoria de 2026-12-01
--     (20261201060002) mediu security_invoker=true em produção; o linter
--     voltou a acusar definer, ou seja um CREATE OR REPLACE posterior zerou
--     a reloption. Volta a invoker: authenticated tem SELECT em products e
--     categories (medido em 20261210003000), então kit e MOQ continuam
--     lendo o mesmo mínimo.
--   - `_bkp_products_padronizacao_id_20261221` e `_bkp_profiles_org_20261206`
--     são backups de rollback (20261221090000 e 20261206111500): não podem
--     ser dropados. Recebem RLS (sem policy = nega para anon/authenticated)
--     e perdem todo privilégio de anon/authenticated/PUBLIC. service_role
--     (BYPASSRLS) continua lendo/gravando para o rollback.
--
--  As views que seguem security_invoker=false por desenho estão revisadas em
--  scripts/check-supabase-linter.mjs (REVIEWED_SECURITY_DEFINER_VIEWS e
--  REVIEWED_AUTH_USERS_VIEWS).
--
--  Rollback: supabase/rollbacks/20261227090000_rollback.sql
-- ============================================================

-- 1) vw_products_min_quantity volta a rodar como quem consulta.
revoke all on public.vw_products_min_quantity from public, anon;
grant select on public.vw_products_min_quantity to authenticated, service_role;
alter view public.vw_products_min_quantity set (security_invoker = on);

-- 2) Backups de rollback: RLS ligada e sem privilégio para cliente.
do $$
declare
  t text;
begin
  foreach t in array array[
    '_bkp_products_padronizacao_id_20261221',
    '_bkp_profiles_org_20261206'
  ] loop
    if to_regclass(format('public.%I', t)) is null then
      raise notice 'tabela public.% ausente — nada a fazer', t;
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;

-- 3) Falha a migration se o estado esperado não ficou de pé.
do $$
declare
  r record;
begin
  for r in
    select c.relname, c.relrowsecurity, coalesce(c.reloptions::text, '') as opts,
           has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
           has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind in ('v', 'r')
       and c.relname in (
         'vw_products_min_quantity',
         '_bkp_products_padronizacao_id_20261221',
         '_bkp_profiles_org_20261206')
  loop
    if r.relname = 'vw_products_min_quantity' then
      if r.opts not like '%security_invoker=on%' and r.opts not like '%security_invoker=true%' then
        raise exception 'vw_products_min_quantity ficou sem security_invoker=on (reloptions=%)', r.opts;
      end if;
      if r.anon_select then
        raise exception 'vw_products_min_quantity ficou legível por anon';
      end if;
    else
      if not r.relrowsecurity then
        raise exception 'RLS ficou desligada em %', r.relname;
      end if;
      if r.anon_select or r.auth_select then
        raise exception '% ficou legível por anon/authenticated', r.relname;
      end if;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
