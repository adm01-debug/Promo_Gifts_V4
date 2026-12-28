-- Resto do ADV-PERF-001: 16 policies em TABELA VIVA ainda reavaliam auth.uid()
-- uma vez por linha.
--
-- Contexto: a migration 20261022100010 (perf_rls_auth_uid_wrapper) embrulhou
-- auth.uid() em (SELECT auth.uid()) nas policies de tabelas `_archive_*` e
-- `_bkp_*`, mas deixou de fora as tabelas vivas. Em 2026-12-17 a leitura de
-- pg_policies no banco canônico mostrava: 1119 policies em `public`, 656 usando
-- a função, e 16 delas ainda com a chamada CRUA — nenhuma em tabela de backup.
--
-- Por que importa: dentro de uma policy RLS, `auth.uid()` cru é avaliado para
-- CADA linha examinada. Embrulhado em `(SELECT auth.uid())`, o planner o
-- promove a InitPlan e avalia UMA vez por consulta. O resultado é idêntico
-- (auth.uid() é STABLE e não depende da linha), então NÃO há mudança de
-- permissão: quem lia continua lendo, quem não lia continua sem ler. É só
-- plano de execução. As tabelas mais afetadas são as quentes: `order_items`
-- (4 policies) e `user_roles` (4), esta última consultada por quase toda
-- policy do schema via is_admin_strict/is_dev.
--
-- Desenho: em vez de reescrever 16 expressões à mão (cada uma com EXISTS,
-- JOIN e subconsulta — risco de errar uma e abrir ou fechar acesso por
-- engano), a migration lê a expressão que ESTÁ no banco e troca só o trecho
-- `auth.uid()` por `( SELECT auth.uid() )`. O escopo é fechado pela allowlist
-- abaixo: nenhuma policy fora dela é tocada.
--
-- Idempotente: o filtro exige a chamada crua, então a segunda execução não
-- encontra nada e não faz nada. Em banco limpo (bootstrap) o laço também sai
-- vazio, porque as policies ainda não existem.
--
-- Rollback: supabase/rollbacks/20261227151000_rollback.sql

DO $do$
DECLARE
  -- As 16 policies, conferidas em pg_policies no canônico em 2026-12-17.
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
  r          record;
  tocadas    int := 0;
  ignoradas  int := 0;
BEGIN
  FOR i IN 1 .. array_length(alvo, 1) LOOP
    SELECT p.tablename, p.policyname, p.qual, p.with_check
      INTO r
      FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND p.tablename  = alvo[i][1]
       AND p.policyname = alvo[i][2]
       -- Só age se a chamada ainda estiver crua. Se já foi embrulhada (por
       -- esta migration rodando de novo, ou por outra mão), não mexe.
       AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) ~ '(^|[^(])auth\.uid\(\)'
       AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) !~ 'SELECT auth\.uid\(\)';

    IF NOT FOUND THEN
      ignoradas := ignoradas + 1;
      CONTINUE;
    END IF;

    EXECUTE format(
      'ALTER POLICY %I ON public.%I%s%s',
      r.policyname,
      r.tablename,
      CASE WHEN r.qual IS NOT NULL
           THEN ' USING (' || replace(r.qual, 'auth.uid()', '( SELECT auth.uid() )') || ')'
           ELSE '' END,
      CASE WHEN r.with_check IS NOT NULL
           THEN ' WITH CHECK (' || replace(r.with_check, 'auth.uid()', '( SELECT auth.uid() )') || ')'
           ELSE '' END
    );
    tocadas := tocadas + 1;
  END LOOP;

  RAISE NOTICE 'ADV-PERF-001 (resto): % policy(ies) embrulhada(s), % já em dia ou ausente(s).',
    tocadas, ignoradas;
END
$do$;

-- Conferência: depois desta migration, a consulta abaixo tem de devolver 0
-- para as tabelas da allowlist.
DO $check$
DECLARE
  sobrando int;
BEGIN
  SELECT count(*) INTO sobrando
    FROM pg_policies
   WHERE schemaname = 'public'
     AND tablename IN ('admin_audit_log','ai_workflows','consent_logs','crm_callback_events',
                       'order_items','quote_history','user_favorites','user_ip_allowlist','user_roles')
     AND (coalesce(qual, '') || coalesce(with_check, '')) ~ '(^|[^(])auth\.uid\(\)'
     AND (coalesce(qual, '') || coalesce(with_check, '')) !~ 'SELECT auth\.uid\(\)';

  IF sobrando > 0 THEN
    RAISE EXCEPTION 'ADV-PERF-001: ainda restam % policy(ies) com auth.uid() cru nas tabelas da allowlist.', sobrando;
  END IF;
END
$check$;
