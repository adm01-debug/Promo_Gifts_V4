-- Migration: 20261209121500_seguranca_orfaos_hardening_grants_gatilhos
-- Rollback: supabase/rollbacks/20261209121500_rollback.sql
--
-- Lote "órfãos de segurança 1" (funções sem chamador). Verificado no banco de produção
-- (doufsxqlfjyuvxuezpln, só leitura) em 2026-12-09:
--
-- 1. deactivate_products(uuid[]) — SECURITY INVOKER, sem guarda de papel, com EXECUTE para
--    PUBLIC/anon/authenticated e nenhum chamador (src, edges, cron). Era um atalho que
--    desativa produto em lote sem passar pelo pedido de desativação com aprovação humana.
--    Revoga EXECUTE de PUBLIC/anon/authenticated (service_role e postgres ficam) e registra
--    o caminho correto no COMMENT. Sem DROP.
--
-- 2. is_org_member(uuid, uuid) — SECURITY DEFINER com _user_id arbitrário e EXECUTE para
--    authenticated: qualquer usuário logado consultava a participação de QUALQUER usuário em
--    QUALQUER organização (a RLS de organization_members só mostra as próprias linhas).
--    Nenhuma policy ou função usa is_org_member (as policies usam user_is_org_member).
--    Revoga EXECUTE de PUBLIC/anon/authenticated. Sem DROP.
--
-- 3. snapshot_hardening_status() e notify_hardening_regression() — os crons que as chamavam
--    (snapshot-hardening-daily, hardening-regression-check-daily) não existem mais no banco:
--    hardening_health_snapshots tem 0 linhas e o gráfico HardeningTrendChart fica vazio.
--    Além disso as duas funções procuram o job 'cleanup-security-logs-daily', mas o job vivo
--    chama-se 'cleanup-security-logs' (jobid 21), então o item "job de limpeza" sempre
--    falharia. Corrige o nome nas duas funções (corpo idêntico ao de produção, só o jobname,
--    a mensagem e pg_temp no search_path) e agenda SOMENTE o snapshot diário.
--    O alerta diário (notify_hardening_regression) NÃO é agendado aqui: a regra "tabela
--    sensível em realtime" hoje reprova por discount_approval_requests (publicada
--    de propósito por 20260622142841) e, se a PR do kit_comments entrar, também por
--    kit_comments; agendar o alerta notificaria os admins todo dia por algo conhecido.
--    Decisão do dono pendente (ver PR). Corpo das funções e permissões não mudam
--    (EXECUTE só service_role/postgres, CREATE OR REPLACE preserva o ACL).
--
-- 4. enforce_created_by_owner() — função de gatilho sem nenhum gatilho em produção. A
--    migration 20260426135521 deveria ter criado trg_owner__<tabela>__created_by nas 4
--    tabelas abaixo, mas o banco só tem os 9 gatilhos de user_id/seller_id. Liga o gatilho
--    (BEFORE INSERT): preenche created_by com auth.uid() quando vem nulo e bloqueia
--    falsificação por quem não pode agir em nome de outros. Atenção: papéis admin/manager/
--    supervisor/dev PASSAM por _can_act_on_behalf_of_others(), então o gatilho completa a
--    trilha de autoria (created_by nulo), mas não impede admin/dev de gravar autoria alheia.
--    service_role (auth.uid() nulo) segue passando, então as edges mcp-keys-* não mudam.
--
-- Nenhuma alteração de dado. Idempotente.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. deactivate_products: fora do alcance de usuários
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.deactivate_products(uuid[]) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.deactivate_products(uuid[]) IS
  'OBSOLETA (sem chamador). Desativação de produto exige aprovação humana: use fn_bulk_request_deactivation (pedido de desativação). EXECUTE revogado de PUBLIC/anon/authenticated em 20261209121500; sem DROP.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. is_org_member: não consultável por usuário logado
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.is_org_member(uuid, uuid) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.is_org_member(uuid, uuid) IS
  'LEGADA (sem chamador; as policies usam user_is_org_member(org_id)). SECURITY DEFINER com _user_id arbitrário: EXECUTE revogado de PUBLIC/anon/authenticated em 20261209121500 para que ninguém consulte a participação alheia em organizações. Só service_role.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Hardening: nome correto do job de limpeza + snapshot diário
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.snapshot_hardening_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  _private_buckets int;
  _sensitive_realtime int;
  _pg_trgm_in_extensions boolean;
  _cleanup_job_active boolean;
  _failures text[] := ARRAY[]::text[];
  _score int := 0;
  _max int := 5;
  _details jsonb;
  _snapshot_id uuid;
BEGIN
  SELECT count(*) INTO _private_buckets
  FROM storage.buckets
  WHERE id IN ('personalization-images','product-videos','supplier-logos','component-media')
    AND public = false;
  IF _private_buckets = 4 THEN _score := _score + 1;
  ELSE _failures := _failures || format('Buckets privados: %s/4', _private_buckets); END IF;

  SELECT count(*) INTO _sensitive_realtime
  FROM pg_publication_tables
  WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
    AND tablename IN ('discount_approval_requests','kit_variants','kit_comments');
  IF _sensitive_realtime = 0 THEN _score := _score + 1;
  ELSE _failures := _failures || format('Tabelas sensíveis em realtime: %s', _sensitive_realtime); END IF;

  SELECT EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pg_trgm' AND n.nspname = 'extensions') INTO _pg_trgm_in_extensions;
  IF _pg_trgm_in_extensions THEN _score := _score + 1;
  ELSE _failures := _failures || 'pg_trgm fora do schema extensions'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'cleanup-security-logs' AND active = true
  ) INTO _cleanup_job_active;
  IF _cleanup_job_active THEN _score := _score + 1;
  ELSE _failures := _failures || 'Job cleanup-security-logs inativo'; END IF;

  _score := _score + 1;

  _details := jsonb_build_object(
    'private_buckets_count', _private_buckets,
    'sensitive_realtime_count', _sensitive_realtime,
    'pg_trgm_in_extensions', _pg_trgm_in_extensions,
    'cleanup_job_active', _cleanup_job_active,
    'mfa_enforced_in_app', true);

  INSERT INTO public.hardening_health_snapshots (score, max_score, failures, details)
  VALUES (_score, _max, _failures, _details)
  RETURNING id INTO _snapshot_id;

  RETURN jsonb_build_object('ok', true, 'snapshot_id', _snapshot_id, 'score', _score, 'max', _max);
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_hardening_regression()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _private_buckets int;
  _sensitive_realtime int;
  _pg_trgm_in_extensions boolean;
  _cleanup_job_active boolean;
  _failures text[] := ARRAY[]::text[];
  _score int := 0;
  _max int := 5;
  _admin record;
  _notified int := 0;
  _msg text;
BEGIN
  SELECT count(*) INTO _private_buckets
  FROM storage.buckets
  WHERE id IN ('personalization-images','product-videos','supplier-logos','component-media')
    AND public = false;
  IF _private_buckets = 4 THEN _score := _score + 1;
  ELSE _failures := _failures || format('Buckets privados: %s/4', _private_buckets); END IF;

  SELECT count(*) INTO _sensitive_realtime
  FROM pg_publication_tables
  WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
    AND tablename IN ('discount_approval_requests','kit_variants','kit_comments');
  IF _sensitive_realtime = 0 THEN _score := _score + 1;
  ELSE _failures := _failures || format('Tabelas sensíveis em realtime: %s', _sensitive_realtime); END IF;

  SELECT EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pg_trgm' AND n.nspname = 'extensions') INTO _pg_trgm_in_extensions;
  IF _pg_trgm_in_extensions THEN _score := _score + 1;
  ELSE _failures := _failures || 'pg_trgm fora do schema extensions'; END IF;

  SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-security-logs' AND active = true) INTO _cleanup_job_active;
  IF _cleanup_job_active THEN _score := _score + 1;
  ELSE _failures := _failures || 'Job cleanup-security-logs inativo'; END IF;

  _score := _score + 1;

  IF _score >= _max THEN
    RETURN jsonb_build_object('ok', true, 'score', _score, 'max', _max, 'notified', 0);
  END IF;

  _msg := format('Saúde do hardening caiu para %s/%s. Falhas: %s. Acesse /admin/seguranca-acesso.',
    _score, _max, array_to_string(_failures, '; '));

  FOR _admin IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.workspace_notifications
      WHERE user_id = _admin.user_id AND category = 'security'
        AND title = '⚠️ Regressão de hardening detectada'
        AND created_at > now() - interval '20 hours'
    ) THEN
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (_admin.user_id, '⚠️ Regressão de hardening detectada', _msg, 'warning', 'security',
        '/admin/seguranca-acesso',
        jsonb_build_object('score', _score, 'max', _max, 'failures', _failures));
      _notified := _notified + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'score', _score, 'max', _max, 'failures', _failures, 'notified', _notified);
END;
$function$;

-- Agenda o snapshot diário (04:05 UTC, como no original) com unschedule prévio idempotente.
DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'snapshot-hardening-daily';

  PERFORM cron.schedule(
    'snapshot-hardening-daily',
    '5 4 * * *',
    $cmd$SELECT public.fn_cron_safe_run(4410::bigint, 'SELECT public.snapshot_hardening_status();', 44000, 'hardening-snapshot');$cmd$
  );
END $sched$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Gatilhos created_by (mesmo padrão dos 9 gatilhos trg_owner__ existentes)
-- ─────────────────────────────────────────────────────────────────────────────
DO $trg$
DECLARE
  tbl text;
  trg text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['external_connections','outbound_webhooks','inbound_webhook_endpoints','mcp_api_keys']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'created_by'
    ) THEN
      trg := format('trg_owner__%s__created_by', tbl);
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', trg, tbl);
      EXECUTE format(
        'CREATE TRIGGER %I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enforce_created_by_owner()',
        trg, tbl
      );
    END IF;
  END LOOP;
END $trg$;
