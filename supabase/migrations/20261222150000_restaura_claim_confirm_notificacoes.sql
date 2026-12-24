-- Renumerada de 20261207150000 para 20261222150000 em 2026-12-12: a versao 20261207150000 ja pertence a outra
-- migration (colisao de nome que reprovava scripts/check-migration-filename-contract.mjs).
-- Conteudo inalterado, fora este cabecalho e o proprio carimbo de versao.
-- Restaura o modelo claim/confirm de entrega de notificações (P0).
--
-- Regressão: a migration 20260623201801, ao recriar RPCs "ausentes" (mismatch de
-- assinatura no baseline), substituiu o desenho de 20260604000006/0008 por um
-- SELECT simples + UPDATE is_read = true. Resultado: a cada execução do cron
-- (a cada 10 min) TODAS as notificações de TODOS os usuários eram marcadas como
-- lidas, independentemente de o usuário tê-las visto. O sino ficava vazio.
--
-- Este arquivo NÃO cria um modelo novo: restaura o que já existia.
--   claim   -> process_notifications_queue grava lease de 15 min, não marca lida
--   confirm -> confirm_notifications_dispatched grava dispatched_at após entrega
--   recovery-> lease expirado volta a ser reivindicável (at-least-once)
-- "Lida" volta a ser um estado exclusivo do usuário (workspace_notifications
-- .is_read), nunca do pipeline de entrega.

ALTER TABLE public.workspace_notifications
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispatch_claim_expires_at TIMESTAMPTZ;

-- Backfill: notificações que o bug marcou como lidas nunca foram realmente
-- entregues nem vistas. Reclassificadas como "não lidas e não despachadas" para
-- não perder aviso. Só toca linhas criadas dentro da janela do bug (>= 20260623)
-- e apenas quando ninguém de fato confirmou entrega.
UPDATE public.workspace_notifications
SET is_read = false,
    dispatched_at = NULL,
    dispatch_claim_expires_at = NULL
WHERE is_read = true
  AND dispatched_at IS NULL
  AND created_at >= TIMESTAMPTZ '2026-06-23 00:00:00+00'
  AND COALESCE((metadata ->> 'read_source'), '') <> 'user';

-- Evidência de autoria da leitura, para que o backfill acima seja seguro e
-- idempotente e para que novas leituras legítimas não sejam desfeitas.
COMMENT ON COLUMN public.workspace_notifications.is_read IS
  'Lido pelo usuario (acao do proprio usuario no sino). Nunca e escrito pelo pipeline de entrega; ver dispatched_at.';

CREATE INDEX IF NOT EXISTS idx_workspace_notifications_undispatched
  ON public.workspace_notifications (created_at)
  WHERE dispatched_at IS NULL;

-- Fase 1: claim. Devolve as linhas e grava apenas o lease.
DROP FUNCTION IF EXISTS public.process_notifications_queue(integer);
CREATE FUNCTION public.process_notifications_queue(p_limit INT DEFAULT 500)
RETURNS TABLE (
  id UUID, user_id UUID, title TEXT, message TEXT,
  type TEXT, category TEXT, created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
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

  -- Alias obrigatorio: created_at existe como OUT param do RETURNS TABLE e a
  -- referencia nua e ambigua em PL/pgSQL.
  DELETE FROM public.workspace_notifications wn_purge
  WHERE wn_purge.dispatched_at IS NOT NULL
    AND wn_purge.is_read = true
    AND wn_purge.created_at < NOW() - INTERVAL '90 days';
END;
$$;

-- Fase 2: confirm. Nunca escreve is_read; grava apenas dispatched_at.
-- DROP necessario: o retorno muda de void (20260623201801) para int (conta confirmadas).
DROP FUNCTION IF EXISTS public.confirm_notifications_dispatched(uuid[]);
CREATE FUNCTION public.confirm_notifications_dispatched(p_ids UUID[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_count INT;
BEGIN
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
$$;

-- PUBLIC e o caminho pelo qual anon/authenticated herdam EXECUTE. Revogar em
-- PUBLIC basta e nao quebra em Postgres sem os roles do Supabase (teste local).
REVOKE EXECUTE ON FUNCTION public.process_notifications_queue(integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.confirm_notifications_dispatched(uuid[]) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.process_notifications_queue(integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.confirm_notifications_dispatched(uuid[]) TO service_role;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE EXECUTE ON FUNCTION public.process_notifications_queue(integer) FROM authenticated;
    REVOKE EXECUTE ON FUNCTION public.confirm_notifications_dispatched(uuid[]) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE EXECUTE ON FUNCTION public.process_notifications_queue(integer) FROM anon;
    REVOKE EXECUTE ON FUNCTION public.confirm_notifications_dispatched(uuid[]) FROM anon;
  END IF;
END $$;

COMMENT ON FUNCTION public.process_notifications_queue IS
  'Reivindica notificacoes nao despachadas com lease de 15 min. NAO marca como lida. Chamar confirm_notifications_dispatched() apos entrega.';
COMMENT ON FUNCTION public.confirm_notifications_dispatched IS
  'Grava dispatched_at apos entrega confirmada. Nao altera is_read. Idempotente.';
