-- =============================================================================
-- Trava no banco: o Gifts não grava approved/rejected/converted em quotes.status.
-- Rollback: supabase/rollbacks/20261224190000_rollback.sql
--
-- REGRA DE NEGÓCIO (dono, 13/12/2026): aprovação, recusa e pedido do orçamento
-- acontecem só no Promo Champions V2.1 (aprovação por e-mail corporativo, RN-24).
-- O Gifts guarda uma cópia para o vendedor montar/replicar/editar. A lista de
-- status é a CHAMPIONS_OWNED_QUOTE_STATUSES de src/lib/quotes/champions-ownership.ts
-- (PR #5321, que tira os botões da tela). Esta migration fecha o mesmo caminho
-- por chamada direta à API (PostgREST e RPC), que a tela não cobre.
--
-- CAMINHO DE RETORNO DO CHAMPIONS (o único que continua gravando esses status):
--   Champions supabase/functions/notify-v4-quote-status (POST em V4_CALLBACK_URL
--   com x-api-key) -> edge do Gifts supabase/functions/receive-crm-callback
--   (cliente service_role, index.ts:208-213) -> RPC public.fn_apply_crm_callback
--   (index.ts:308). O reprocessamento manual (crm-callback-reprocess, index.ts:131)
--   usa a mesma RPC.
--
-- O QUE MUDA:
--   1. Gatilho BEFORE INSERT OR UPDATE OF status em public.quotes recusa (42501)
--      gravar approved/rejected/converted, salvo quando a flag local da transação
--      `promo.quote_status_from_champions` = 'on' E o papel atual não é anon nem
--      authenticated. Só fn_apply_crm_callback liga a flag, em volta do UPDATE, e
--      ela roda como dono (SECURITY DEFINER). Linhas que já estão nesses status
--      não são tocadas: o gatilho só age quando o status MUDA para um deles.
--   2. fn_apply_crm_callback: mesma lógica da versão em produção (lida em
--      13/12/2026 via pg_get_functiondef), com a flag em volta dos 3 UPDATEs de
--      status e search_path no padrão do repo. EXECUTE só para service_role
--      (hoje authenticated também executa e furaria a trava).
--   3. REVOKE EXECUTE de PUBLIC/anon/authenticated em convert_quote_to_order,
--      sign_quote_response, submit_quote_response e create_quote_approval_link
--      (service_role mantém).
--
-- ESTADO MEDIDO EM PRODUÇÃO (13/12/2026, endpoint read-only): quotes tem 8 linhas
-- (draft 2, pending 1, expired 5) — nenhuma em approved/rejected/converted.
-- =============================================================================

-- 1) Gatilho da trava ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_quotes_block_champions_owned_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.status IS NULL OR NEW.status NOT IN ('approved', 'rejected', 'converted') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  -- GUARD: única porta liberada = public.fn_apply_crm_callback (retorno do
  -- Promo Champions). Ela liga a flag local e roda como dono; um usuário logado
  -- (current_user = authenticated/anon) nunca passa, mesmo com a flag.
  IF pg_catalog.current_setting('promo.quote_status_from_champions', true) = 'on'
     AND current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Aprovação, recusa e pedido ficam no Promo Champions: o Gifts não grava o status % (orçamento %)',
    NEW.status, COALESCE(NEW.quote_number, NEW.id::text)
    USING ERRCODE = '42501',
          HINT = 'O status oficial chega pelo retorno do Champions (receive-crm-callback -> fn_apply_crm_callback).';
END;
$function$;

COMMENT ON FUNCTION public.fn_quotes_block_champions_owned_status() IS
  'Recusa gravar approved/rejected/converted em quotes.status fora do retorno do Promo Champions (fn_apply_crm_callback). Migration 20261224190000.';

REVOKE EXECUTE ON FUNCTION public.fn_quotes_block_champions_owned_status() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_quotes_block_champions_owned_status ON public.quotes;
CREATE TRIGGER trg_quotes_block_champions_owned_status
  BEFORE INSERT OR UPDATE OF status ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_block_champions_owned_status();

-- 2) Retorno do Champions liga a flag em volta dos UPDATEs de status ----------
CREATE OR REPLACE FUNCTION public.fn_apply_crm_callback(p_quote_id uuid, p_event_type text, p_occurred_at timestamp with time zone, p_approved_by text DEFAULT NULL::text, p_rejection_reason text DEFAULT NULL::text, p_order_id uuid DEFAULT NULL::uuid, p_order_number text DEFAULT NULL::text)
 RETURNS TABLE(affected integer, applied boolean, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _rows           INTEGER;
  _current_status TEXT;
BEGIN
  -- fix_version=2026-07-10-fn-apply-state-validation ANTI-REGRESSÃO
  -- Adiciona validação de transição de estado para evitar sequências inválidas
  -- (ex: rejected→converted, expired→approved, converted→rejected, etc.)
  -- GUARD (20261224190000): a flag promo.quote_status_from_champions é a única
  -- porta da trava fn_quotes_block_champions_owned_status; liga só em volta do
  -- UPDATE de status e desliga logo depois.

  CASE p_event_type

    WHEN 'sent_to_client' THEN
      -- sent_to_client não muda status, só atualiza datas — sem restrição de estado
      UPDATE public.quotes
      SET last_sent_at = p_occurred_at,
          sent_at      = COALESCE(sent_at, p_occurred_at),
          updated_at   = NOW()
      WHERE id = p_quote_id;
      GET DIAGNOSTICS _rows = ROW_COUNT;

    WHEN 'approved' THEN
      -- Só quotes em 'draft' podem ser aprovadas pelo cliente
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status NOT IN ('draft') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:' || _current_status || '->approved'; RETURN;
      END IF;
      PERFORM pg_catalog.set_config('promo.quote_status_from_champions', 'on', true);
      UPDATE public.quotes
      SET status                  = 'approved',
          approved_at             = p_occurred_at,
          client_response         = 'approved',
          client_response_at      = p_occurred_at,
          approved_by_client_name = COALESCE(p_approved_by, approved_by_client_name),
          updated_at              = NOW()
      WHERE id = p_quote_id;
      GET DIAGNOSTICS _rows = ROW_COUNT;
      PERFORM pg_catalog.set_config('promo.quote_status_from_champions', 'off', true);

    WHEN 'rejected' THEN
      -- Só quotes em 'draft' ou 'approved' podem ser rejeitadas
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status NOT IN ('draft', 'approved') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:' || _current_status || '->rejected'; RETURN;
      END IF;
      PERFORM pg_catalog.set_config('promo.quote_status_from_champions', 'on', true);
      UPDATE public.quotes
      SET status             = 'rejected',
          client_response    = 'rejected',
          client_response_at = p_occurred_at,
          client_feedback    = COALESCE(p_rejection_reason, client_feedback),
          updated_at         = NOW()
      WHERE id = p_quote_id;
      GET DIAGNOSTICS _rows = ROW_COUNT;
      PERFORM pg_catalog.set_config('promo.quote_status_from_champions', 'off', true);

    WHEN 'order_created' THEN
      -- Só quotes em 'approved' podem ser convertidas em pedido
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status NOT IN ('approved') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:' || _current_status || '->converted'; RETURN;
      END IF;
      PERFORM pg_catalog.set_config('promo.quote_status_from_champions', 'on', true);
      UPDATE public.quotes
      SET status                = 'converted',
          converted_at          = p_occurred_at,
          converted_to_order_id = COALESCE(p_order_id, converted_to_order_id),
          conversion_notes      = CASE
                                    WHEN p_order_number IS NOT NULL
                                    THEN 'Pedido criado no CRM: ' || p_order_number
                                    ELSE conversion_notes
                                  END,
          updated_at            = NOW()
      WHERE id = p_quote_id;
      GET DIAGNOSTICS _rows = ROW_COUNT;
      PERFORM pg_catalog.set_config('promo.quote_status_from_champions', 'off', true);

    WHEN 'expired' THEN
      -- Quotes 'converted' não podem expirar (negócio já foi fechado)
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status IN ('converted') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:converted->expired'; RETURN;
      END IF;
      UPDATE public.quotes
      SET status     = 'expired',
          updated_at = NOW()
      WHERE id = p_quote_id;
      GET DIAGNOSTICS _rows = ROW_COUNT;

    ELSE
      RETURN QUERY SELECT 0, FALSE, 'unknown_event_type: ' || COALESCE(p_event_type, 'NULL');
      RETURN;
  END CASE;

  IF _rows = 0 THEN
    RETURN QUERY SELECT 0, FALSE, 'quote_not_found';
  ELSE
    RETURN QUERY SELECT _rows, TRUE, p_event_type || '_applied';
  END IF;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.fn_apply_crm_callback(uuid, text, timestamp with time zone, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_apply_crm_callback(uuid, text, timestamp with time zone, text, text, uuid, text) TO service_role;

-- 3) RPCs de aprovação/conversão saem do alcance do usuário do Gifts -----------
REVOKE EXECUTE ON FUNCTION public.convert_quote_to_order(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.convert_quote_to_order(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) TO service_role;
