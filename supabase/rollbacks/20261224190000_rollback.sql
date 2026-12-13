-- Rollback: 20261224190000_trava_status_champions_em_quotes.sql
-- Volta ao estado de produção lido em 13/12/2026 (pg_get_functiondef + aclexplode,
-- endpoint read-only): sem a trava em quotes.status, fn_apply_crm_callback sem a
-- flag e com search_path `public`, a matriz fn_quotes_assert_status_transition sem
-- as 3 transições do retorno do Champions, e EXECUTE de volta para quem tinha:
--   fn_apply_crm_callback, convert_quote_to_order, sign_quote_response,
--   create_quote_approval_link -> authenticated; submit_quote_response -> anon.
-- Atenção: isso reabre a aprovação/conversão pelo Gifts (contra a regra do dono).

DROP TRIGGER IF EXISTS trg_quotes_block_champions_owned_status ON public.quotes;
DROP FUNCTION IF EXISTS public.fn_quotes_block_champions_owned_status();

CREATE OR REPLACE FUNCTION public.fn_apply_crm_callback(p_quote_id uuid, p_event_type text, p_occurred_at timestamp with time zone, p_approved_by text DEFAULT NULL::text, p_rejection_reason text DEFAULT NULL::text, p_order_id uuid DEFAULT NULL::uuid, p_order_number text DEFAULT NULL::text)
 RETURNS TABLE(affected integer, applied boolean, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _rows           INTEGER;
  _current_status TEXT;
BEGIN
  -- fix_version=2026-07-10-fn-apply-state-validation ANTI-REGRESSÃO
  -- Adiciona validação de transição de estado para evitar sequências inválidas
  -- (ex: rejected→converted, expired→approved, converted→rejected, etc.)

  CASE p_event_type

    WHEN 'sent_to_client' THEN
      -- sent_to_client não muda status, só atualiza datas — sem restrição de estado
      UPDATE public.quotes
      SET last_sent_at = p_occurred_at,
          sent_at      = COALESCE(sent_at, p_occurred_at),
          updated_at   = NOW()
      WHERE id = p_quote_id;

    WHEN 'approved' THEN
      -- Só quotes em 'draft' podem ser aprovadas pelo cliente
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status NOT IN ('draft') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:' || _current_status || '->approved'; RETURN;
      END IF;
      UPDATE public.quotes
      SET status                  = 'approved',
          approved_at             = p_occurred_at,
          client_response         = 'approved',
          client_response_at      = p_occurred_at,
          approved_by_client_name = COALESCE(p_approved_by, approved_by_client_name),
          updated_at              = NOW()
      WHERE id = p_quote_id;

    WHEN 'rejected' THEN
      -- Só quotes em 'draft' ou 'approved' podem ser rejeitadas
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status NOT IN ('draft', 'approved') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:' || _current_status || '->rejected'; RETURN;
      END IF;
      UPDATE public.quotes
      SET status             = 'rejected',
          client_response    = 'rejected',
          client_response_at = p_occurred_at,
          client_feedback    = COALESCE(p_rejection_reason, client_feedback),
          updated_at         = NOW()
      WHERE id = p_quote_id;

    WHEN 'order_created' THEN
      -- Só quotes em 'approved' podem ser convertidas em pedido
      SELECT status INTO _current_status FROM public.quotes WHERE id = p_quote_id;
      IF _current_status IS NULL THEN
        RETURN QUERY SELECT 0, FALSE, 'quote_not_found'; RETURN;
      END IF;
      IF _current_status NOT IN ('approved') THEN
        RETURN QUERY SELECT 0, FALSE, 'invalid_transition:' || _current_status || '->converted'; RETURN;
      END IF;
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

    ELSE
      RETURN QUERY SELECT 0, FALSE, 'unknown_event_type: ' || COALESCE(p_event_type, 'NULL');
      RETURN;
  END CASE;

  GET DIAGNOSTICS _rows = ROW_COUNT;

  IF _rows = 0 THEN
    RETURN QUERY SELECT 0, FALSE, 'quote_not_found';
  ELSE
    RETURN QUERY SELECT _rows, TRUE, p_event_type || '_applied';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quotes_assert_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_allowed text[];
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_allowed := CASE OLD.status
    WHEN 'draft'            THEN ARRAY['pending', 'pending_approval', 'sent', 'cancelled']
    WHEN 'pending_approval' THEN ARRAY['draft', 'pending', 'cancelled']
    WHEN 'pending'          THEN ARRAY['draft', 'pending_approval', 'sent', 'expired', 'cancelled']
    WHEN 'sent'             THEN ARRAY['approved', 'rejected', 'viewed', 'pending', 'expired', 'cancelled']
    WHEN 'viewed'           THEN ARRAY['approved', 'rejected', 'pending', 'expired', 'cancelled']
    WHEN 'approved'         THEN ARRAY['converted']
    WHEN 'converted'        THEN ARRAY[]::text[]
    WHEN 'rejected'         THEN ARRAY['draft', 'sent', 'cancelled']
    WHEN 'expired'          THEN ARRAY['draft', 'pending', 'sent', 'cancelled']
    WHEN 'cancelled'        THEN ARRAY[]::text[]
    ELSE NULL
  END;

  -- Status fora da matriz conhecida (valor futuro de enum) nao e bloqueado por
  -- este trigger: evita travar a aplicacao antes de a matriz ser atualizada.
  IF v_allowed IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status = ANY (v_allowed) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Transicao de status de orcamento nao permitida: % -> % (orcamento %)',
    OLD.status, NEW.status, COALESCE(NEW.quote_number, NEW.id::text)
    USING ERRCODE = '23514',
          HINT = 'A matriz de transicoes esta em src/lib/quote-status-config.ts (QUOTE_VALID_TRANSITIONS). Crie um novo orcamento em vez de reabrir um encerrado.';
END;
$function$;

GRANT EXECUTE ON FUNCTION public.fn_apply_crm_callback(uuid, text, timestamp with time zone, text, text, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.convert_quote_to_order(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) TO anon, service_role;
