-- Migration: 20261207200000_notification_queue_lease_state
-- Rollback: supabase/rollbacks/20261207200000_rollback.sql
--
-- P0 #9 da revalidacao-2026-12-05: o cron `process-queue` (jobid 217, a cada
-- 10 min) marcava como LIDA toda notificacao nao lida. Producao em 2026-12-07:
-- workspace_notifications total=4234, unread=0 — o usuario nunca ve nada.
--
-- Causa: as migrations 20260604000006 (dispatched_at) e 20260604000008 (lease)
-- existem no repositorio e NUNCA foram aplicadas em schema_migrations. No dia
-- 23/06 a 20260623201801 recriou as duas RPCs em versao simplificada, onde
-- confirm_notifications_dispatched e literalmente:
--
--   UPDATE public.workspace_notifications SET is_read = true WHERE id = ANY(p_ids)
--
-- Ou seja: "confirmar entrega na fila" foi implementado como "marcar lida",
-- misturando estado da fila com estado de leitura do usuario. A UI
-- (useWorkspaceNotifications) e a unica dona legitima de is_read.
--
-- Esta migration entrega o modelo de duas fases das duas migrations originais,
-- juntas e na ordem correta:
--
--   fase 1  process_notifications_queue  -> pega 500 nao despachadas, grava
--                                          lease de 15 min (dispatch_claim_expires_at)
--                                          e NAO toca em is_read nem em dispatched_at
--   fase 2  confirm_notifications_dispatched(ids) -> so marca dispatched_at quando
--                                          ha lease ativo; is_read NUNCA e alterado
--   recuperacao: lease expirado volta para a fila (at-least-once). Worker que
--   morre no meio nao perde notificacao.
--
-- Backfill de dispatched_at: as 4234 linhas existentes foram marcadas is_read=true
-- pela versao com bug. Sem backfill elas voltariam TODAS para a fila e seriam
-- reentregues. Marcar dispatched_at = created_at preserva o passado e limpa por
-- retencao normalmente. is_read NAO e alterado no backfill.

-- Esta versao ja esta em producao desde 07/12/2026 (aplicada fora do fluxo pela PR #4571; o
-- repositorio so passou a descreve-la na PR de alinhamento). O backfill so roda quando a coluna
-- nasce aqui, para que reaplicar em producao nao marque como despachada notificacao lida e
-- ainda nao enviada.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'workspace_notifications'
                    AND column_name = 'dispatched_at') THEN
    ALTER TABLE public.workspace_notifications ADD COLUMN dispatched_at TIMESTAMPTZ;
    UPDATE public.workspace_notifications
       SET dispatched_at = created_at
     WHERE dispatched_at IS NULL
       AND is_read = true;
  END IF;
END $$;

ALTER TABLE public.workspace_notifications
  ADD COLUMN IF NOT EXISTS dispatch_claim_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_workspace_notifications_undispatched
  ON public.workspace_notifications (created_at ASC)
  WHERE dispatched_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_workspace_notifications_unread
  ON public.workspace_notifications (user_id, created_at DESC)
  WHERE is_read = false;

-- ── fase 1: claim com lease ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.process_notifications_queue(
  p_limit integer DEFAULT 500
)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  title TEXT,
  message TEXT,
  type TEXT,
  category TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
    WITH claimed AS (
      SELECT wn.id
      FROM public.workspace_notifications wn
      WHERE wn.dispatched_at IS NULL
        AND (wn.dispatch_claim_expires_at IS NULL
             OR wn.dispatch_claim_expires_at < NOW())
      ORDER BY wn.created_at ASC
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
    )
    UPDATE public.workspace_notifications wn
       SET dispatch_claim_expires_at = NOW() + INTERVAL '15 minutes'
      FROM claimed
     WHERE wn.id = claimed.id
    RETURNING wn.id, wn.user_id, wn.title, wn.message, wn.type, wn.category, wn.created_at;

  -- Retencao: so apaga o que ja foi confirmado E ja foi lido pelo usuario.
  -- Colunas qualificadas: created_at e is_read colidem com o RETURNS TABLE.
  DELETE FROM public.workspace_notifications wn
   WHERE wn.dispatched_at IS NOT NULL
     AND wn.is_read = true
     AND wn.created_at < NOW() - INTERVAL '90 days';
END;
$function$;

-- ── fase 2: confirmacao de entrega (NAO mexe em is_read) ────────────────────
-- Versao em producao (20260623201801) retorna void; o tipo muda para integer,
-- entao CREATE OR REPLACE nao serve e o corpo antigo precisa sair antes.
DROP FUNCTION IF EXISTS public.confirm_notifications_dispatched(uuid[]);
CREATE OR REPLACE FUNCTION public.confirm_notifications_dispatched(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN 0;
  END IF;

  UPDATE public.workspace_notifications
     SET dispatched_at = NOW(),
         dispatch_claim_expires_at = NULL
   WHERE id = ANY(p_ids)
     AND dispatched_at IS NULL
     AND dispatch_claim_expires_at IS NOT NULL
     AND dispatch_claim_expires_at > NOW();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.process_notifications_queue(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_notifications_dispatched(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_notifications_queue(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_notifications_dispatched(uuid[]) TO service_role;

COMMENT ON FUNCTION public.process_notifications_queue IS
  'Claim de notificacoes nao despachadas com lease de 15 min. NAO altera is_read '
  'nem dispatched_at — chame confirm_notifications_dispatched() apos a entrega.';
COMMENT ON FUNCTION public.confirm_notifications_dispatched IS
  'Confirma entrega apos o process-queue: grava dispatched_at e limpa o lease. '
  'NUNCA altera is_read, que e estado do usuario.';

-- ── verificacao executavel ──────────────────────────────────────────────────
DO $verifica$
DECLARE
  v_mexe_is_read boolean;
BEGIN
  SELECT prosrc ~ 'is_read\s*=\s*true' INTO v_mexe_is_read
    FROM pg_proc WHERE proname = 'confirm_notifications_dispatched';

  IF v_mexe_is_read THEN
    RAISE EXCEPTION 'confirm_notifications_dispatched ainda escreve em is_read';
  END IF;
END;
$verifica$;
