-- Migration: 20261214100000_cron_expira_discount_approval_requests
-- Rollback: supabase/rollbacks/20261214100000_rollback.sql
--
-- Fecha dois itens P1/P0 da auditoria que ninguem tinha implementado:
--   * "Expirar discount_approval_requests via cron" (nao_iniciado em 14/12)
--   * "cron reportar falha" no unico job que ainda nao passa por fn_cron_safe_run
--     (`daily-expire-quotes`, jobid 555 - medido em producao em 14/12/2026).
--
-- Estado medido em producao (doufsxqlfjyuvxuezpln, 2026-12-14, somente leitura):
--   * discount_approval_requests: 0 linhas hoje, mas a tabela tem 11 triggers e o funil de
--     aprovacao ja esta em uso pela tela. `valid_until` e gravado ao aprovar
--     (CHECK status<>'approved' OR valid_until IS NOT NULL) e NADA no banco expira essas linhas:
--     uma aprovacao vencida continua valendo como aprovacao no trigger
--     fn_quotes_validate_discount? Nao: ele exige valid_until > now(), entao a quote passa a
--     ser recusada com mensagem generica de "desconto acima do limite" sem explicar que a
--     aprovacao venceu. O vendedor fica preso sem saber por que.
--   * status possiveis: pending | approved | rejected | expired (CHECK). `expired` existe no
--     schema desde o inicio e nenhuma funcao/cron o gravava: codigo morto.
--   * fn_dar_forbid_reopen so bloqueia voltar para 'pending'; pending -> expired e
--     approved -> expired sao transicoes permitidas.
--
-- O que esta migration faz:
--   1. fn_expire_discount_approval_requests(p_pending_ttl interval DEFAULT '7 days',
--      p_limite integer DEFAULT 500) -> jsonb
--        - approved com valid_until < now()  -> expired
--        - pending criada antes do TTL      -> expired (pedido esquecido na fila nao fica eterno)
--        - devolve {approved_vencidas, pending_vencidas, total}
--      SECURITY DEFINER, search_path fixo, EXECUTE revogado de PUBLIC/anon/authenticated.
--   2. Cron `expire-discount-approval-requests` (diario 03:45 UTC) via fn_cron_safe_run:
--      falha vira RAISE e aparece em v_system_alerts (CRON_FAIL_RECENT).
--   3. `daily-expire-quotes` (jobid 555) passa a rodar por fn_cron_safe_run, com advisory lock
--      proprio: hoje um timeout/erro da funcao e engolido pelo pg_cron e a expiracao de quotes
--      pode parar sem nenhum sinal.
--   4. notify_discount_approval_request ganha o ramo EXITING: quando o pedido sai de 'pending'
--      para 'expired' o vendedor recebe aviso (hoje so approved/rejected notificam, entao a
--      expiracao seria silenciosa).
--
-- Nao muda tela, nao apaga dado: so troca status e notifica. A quote e ressincronizada pelo
-- trigger sync_quote_discount_approval que ja existe (AFTER UPDATE OF status).
--
-- Guarda: tests/sql/esteira/20_lockdown_rpcs_internas.sql cenario 20.6.

CREATE OR REPLACE FUNCTION public.fn_expire_discount_approval_requests(
  p_pending_ttl interval DEFAULT '7 days',
  p_limite      integer  DEFAULT 500
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_approved int := 0;
  v_pending  int := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND session_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'fn_expire_discount_approval_requests: acesso negado' USING ERRCODE = '42501';
  END IF;
  IF p_pending_ttl IS NULL OR p_pending_ttl <= interval '0' THEN
    RAISE EXCEPTION 'fn_expire_discount_approval_requests: p_pending_ttl invalido (%)', p_pending_ttl
      USING ERRCODE = '22023';
  END IF;
  IF p_limite IS NULL OR p_limite <= 0 THEN
    RAISE EXCEPTION 'fn_expire_discount_approval_requests: p_limite invalido (%)', p_limite
      USING ERRCODE = '22023';
  END IF;

  -- Aprovacoes vencidas: valid_until e a validade do desconto concedido.
  WITH alvo AS (
    SELECT d.id
      FROM public.discount_approval_requests d
     WHERE d.status = 'approved'
       AND d.valid_until IS NOT NULL
       AND d.valid_until < now()
     ORDER BY d.valid_until
     LIMIT p_limite
     FOR UPDATE SKIP LOCKED
  )
  UPDATE public.discount_approval_requests d
     SET status = 'expired'
    FROM alvo
   WHERE d.id = alvo.id;
  GET DIAGNOSTICS v_approved = ROW_COUNT;

  -- Pedidos que ninguem respondeu e ficaram na fila para sempre.
  WITH alvo AS (
    SELECT d.id
      FROM public.discount_approval_requests d
     WHERE d.status = 'pending'
       AND d.created_at < now() - p_pending_ttl
     ORDER BY d.created_at
     LIMIT p_limite
     FOR UPDATE SKIP LOCKED
  )
  UPDATE public.discount_approval_requests d
     SET status = 'expired',
         admin_notes = COALESCE(d.admin_notes,
           'Expirado automaticamente: sem resposta do supervisor por ' || p_pending_ttl::text)
    FROM alvo
   WHERE d.id = alvo.id;
  GET DIAGNOSTICS v_pending = ROW_COUNT;

  RETURN jsonb_build_object(
    'approved_vencidas', v_approved,
    'pending_vencidas',  v_pending,
    'total',             v_approved + v_pending
  );
END
$fn$;

COMMENT ON FUNCTION public.fn_expire_discount_approval_requests(interval, integer) IS
  'Expira pedidos de desconto: approved com valid_until vencido e pending mais antigos que o TTL. Chamada pelo cron expire-discount-approval-requests.';

REVOKE EXECUTE ON FUNCTION public.fn_expire_discount_approval_requests(interval, integer) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.fn_expire_discount_approval_requests(interval, integer) TO service_role;

-- 4. Aviso ao vendedor quando o pedido expira (approved ou pending -> expired).
CREATE OR REPLACE FUNCTION public.notify_discount_approval_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE seller_name TEXT; quote_num TEXT; admin_user RECORD;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    SELECT full_name INTO seller_name FROM public.profiles WHERE user_id = NEW.seller_id;
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    FOR admin_user IN SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' LOOP
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (admin_user.user_id, 'Desconto acima do limite',
        COALESCE(seller_name, 'Vendedor') || ' solicitou ' || NEW.requested_discount_percent || '% de desconto no orcamento ' || COALESCE(quote_num, '') || ' (limite: ' || NEW.max_allowed_percent || '%).',
        'warning', 'quotes',
        '/admin/usuarios?tab=discounts&request=' || NEW.id::text,
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num, 'seller_id', NEW.seller_id, 'requested_pct', NEW.requested_discount_percent, 'max_pct', NEW.max_allowed_percent));
    END LOOP;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    IF NEW.status = 'approved' THEN
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, 'Desconto aprovado!',
        'Seu desconto de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' foi aprovado.',
        'success', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    ELSE
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, 'Desconto recusado',
        'Seu desconto de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' foi recusado.' || COALESCE(' Motivo: ' || NEW.admin_notes, ''),
        'warning', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    END IF;
  END IF;
  -- Expiracao (cron): o vendedor precisa saber que perdeu a solicitacao/aprovacao.
  IF TG_OP = 'UPDATE' AND NEW.status = 'expired' AND OLD.status IS DISTINCT FROM 'expired' THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
    VALUES (NEW.seller_id, 'Pedido de desconto expirou',
      CASE
        WHEN OLD.status = 'approved' THEN
          'A aprovacao de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' venceu em ' || to_char(COALESCE(NEW.valid_until, now()), 'DD/MM/YYYY') || '. Solicite novamente se ainda precisar do desconto.'
        ELSE
          'Seu pedido de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' expirou sem resposta do supervisor. Solicite novamente.'
      END,
      'warning', 'quotes', '/orcamentos',
      jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num,
                         'status_anterior', OLD.status, 'valid_until', NEW.valid_until));
  END IF;
  RETURN NEW;
END;
$function$;

-- 2 e 3. Crons (idempotente: unschedule por nome antes de recriar).
DO $cron$
DECLARE
  v_cmd text;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente neste banco; crons nao agendados';
    RETURN;
  END IF;

  -- daily-expire-quotes (jobid 555) -> passa por fn_cron_safe_run
  BEGIN PERFORM cron.unschedule('daily-expire-quotes'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'daily-expire-quotes',
    '30 3 * * *',
    $cmd$SELECT public.fn_cron_safe_run(9260402::bigint, $q$SELECT public.fn_expire_overdue_quotes();$q$, 120000, 'daily-expire-quotes');$cmd$
  );

  -- validacao: nenhum dos dois crons pode estar com chave NULL (chave nula = sem lock)
  SELECT string_agg(jobname, ', ') INTO v_cmd
    FROM cron.job
   WHERE jobname IN ('daily-expire-quotes', 'expire-discount-approval-requests')
     AND command ~* 'fn_cron_safe_run\(\s*NULL';
  IF v_cmd IS NOT NULL THEN
    RAISE EXCEPTION 'crons com chave de lock NULL: %', v_cmd;
  END IF;

  BEGIN PERFORM cron.unschedule('expire-discount-approval-requests'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'expire-discount-approval-requests',
    '45 3 * * *',
    $cmd$SELECT public.fn_cron_safe_run(9260401::bigint, $q$SELECT public.fn_expire_discount_approval_requests();$q$, 60000, 'expire-discount-approval-requests');$cmd$
  );
END
$cron$;