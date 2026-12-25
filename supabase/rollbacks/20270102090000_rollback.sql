-- Rollback de 20270102090000_perf_rls_auth_uid_16_policies_vivas.sql
--
-- Desfaz o embrulho: troca `( SELECT auth.uid() )` de volta por `auth.uid()`
-- nas mesmas 16 policies. Mesma allowlist, mesma leitura da expressão que está
-- no banco — nenhuma expressão é reescrita à mão.
--
-- O regexp aceita as duas grafias porque o Postgres guarda a subconsulta
-- deparseada com o alias de coluna: `( SELECT auth.uid() AS uid)`. Um
-- replace literal de `( SELECT auth.uid() )` não casaria e o rollback não
-- reverteria nada (verificado em Postgres 16 local).
--
-- Nota: isto só devolve o plano de execução antigo (uma avaliação por linha).
-- A permissão é a mesma antes e depois, nos dois sentidos.

DO $do$
DECLARE
  alvo CONSTANT text[][] := ARRAY[
    ['admin_audit_log',     'admin_audit_log_read_scoped'],
    ['ai_workflows',        'ai_workflows_insert_admin'],
    ['consent_logs',        'consent_logs_select_own'],
    ['crm_callback_events', 'Sellers podem ver callbacks dos seus proprios orcamentos'],
    ['order_items',         'order_items_delete_v7'],
    ['order_items',         'order_items_insert_v7'],
    ['order_items',         'order_items_select_v7'],
    ['order_items',         'order_items_update_v7'],
    ['quote_history',       'Sellers can view history of their quotes'],
    ['user_favorites',      'users_create_own_favorites'],
    ['user_ip_allowlist',   'Admins manage user IP allowlist'],
    ['user_ip_allowlist',   'Users can read own IP allowlist'],
    ['user_roles',          'user_roles_admin_manage_v4'],
    ['user_roles',          'user_roles_org_admin_manage_v2'],
    ['user_roles',          'user_roles_supervisor_read_v2'],
    ['user_roles',          'user_roles_supervisor_read_v4']
  ];
  r        record;
  tocadas  int := 0;
BEGIN
  FOR i IN 1 .. array_length(alvo, 1) LOOP
    SELECT p.tablename, p.policyname, p.qual, p.with_check
      INTO r
      FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND p.tablename  = alvo[i][1]
       AND p.policyname = alvo[i][2]
       AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) ~ 'SELECT auth\.uid\(\)';

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    EXECUTE format(
      'ALTER POLICY %I ON public.%I%s%s',
      r.policyname,
      r.tablename,
      CASE WHEN r.qual IS NOT NULL
           THEN ' USING (' || regexp_replace(r.qual, '\(\s*SELECT\s+auth\.uid\(\)(\s+AS\s+uid)?\s*\)', 'auth.uid()', 'g') || ')'
           ELSE '' END,
      CASE WHEN r.with_check IS NOT NULL
           THEN ' WITH CHECK (' || regexp_replace(r.with_check, '\(\s*SELECT\s+auth\.uid\(\)(\s+AS\s+uid)?\s*\)', 'auth.uid()', 'g') || ')'
           ELSE '' END
    );
    tocadas := tocadas + 1;
  END LOOP;

  RAISE NOTICE 'Rollback ADV-PERF-001 (resto): % policy(ies) desembrulhada(s).', tocadas;
END
$do$;
