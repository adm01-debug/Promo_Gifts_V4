-- Migration: 20261130015420_fn_quotes_enforce_transition_matrix
-- Estende fn_quotes_enforce_immutability para validar a matriz completa de
-- transição de status de orçamento (hoje só approved/converted são
-- protegidos no banco).
--
-- Causa: a função só restringe transição quando OLD.status IN ('approved',
-- 'converted') -- "IF OLD.status NOT IN ('approved', 'converted') THEN
-- RETURN NEW; END IF;". Para qualquer outro status de origem (draft,
-- pending, pending_approval, sent, viewed, rejected, expired, cancelled) a
-- transição de status nunca é checada no banco -- um UPDATE direto (RPC,
-- script, SQL manual) pode mover, por exemplo, cancelled -> approved, que
-- a matriz do front (QUOTE_VALID_TRANSITIONS em
-- src/lib/quote-status-config.ts) proíbe explicitamente (cancelled: []).
-- Achado P0 #60 da auditoria de 2026-11-28 ("o banco aceita 54 transições
-- proibidas"). O próprio front já espera essa guarda no banco: o
-- comentário de src/lib/quotes/status-transition.ts diz "traduz o erro de
-- transição do banco (SQLSTATE 23514)".
--
-- Fix: replica QUOTE_VALID_TRANSITIONS em SQL e valida qualquer mudança de
-- status contra ela, para QUALQUER status de origem. A lógica já existente
-- para approved/converted (bloqueio de mudança de valores durante a
-- transição, e a lista de transições permitidas a partir desses dois
-- status) fica EXATAMENTE como estava -- só adiciona a checagem para os
-- demais 8 status de origem, que hoje não têm nenhuma.
--
-- Os bypasses de service_role/auth.uid() IS NULL (migrations, crons, edge
-- functions com service role) continuam intactos e são checados primeiro.
--
-- Rollback: supabase/rollbacks/20261130015420_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pos-apply (como authenticated, sem bypass):
--   UPDATE quotes SET status = 'approved' WHERE status = 'cancelled' AND id = <algum id>;
--   -- deve falhar com SQLSTATE 23514 ("Transição de status não permitida: cancelled para approved").

CREATE OR REPLACE FUNCTION public.fn_quotes_enforce_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _msg text;
  _valid_transitions text[];
BEGIN
  -- fix_version=2026-07-09-immutability-service-role-bypass ANTI-REGRESSÃO
  -- Bypass para service_role via JWT claim (PostgREST com JWT token)
  IF current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- NOVO: Bypass para contexto sem usuário autenticado (service_role sem JWT,
  -- edge functions com service_role_key, execute_sql, migrations, crons).
  -- auth.uid() IS NULL = indicador robusto de service_role sem JWT.
  -- O bypass request.jwt.claim.role acima falha quando NULL (NULL='service_role'→FALSE).
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.* IS NOT DISTINCT FROM NEW.* THEN
    RETURN NEW;
  END IF;

  IF OLD.status IN ('approved', 'converted') THEN
    IF OLD.status <> NEW.status THEN
      IF (OLD.status = 'approved' AND NEW.status IN ('converted', 'expired'))
         OR (OLD.status = 'converted' AND NEW.status = 'expired') THEN
        IF (
          OLD.client_id IS DISTINCT FROM NEW.client_id OR
          OLD.client_name IS DISTINCT FROM NEW.client_name OR
          OLD.subtotal IS DISTINCT FROM NEW.subtotal OR
          OLD.discount_percent IS DISTINCT FROM NEW.discount_percent OR
          OLD.discount_amount IS DISTINCT FROM NEW.discount_amount OR
          OLD.total IS DISTINCT FROM NEW.total OR
          OLD.negotiation_markup_percent IS DISTINCT FROM NEW.negotiation_markup_percent OR
          OLD.real_subtotal IS DISTINCT FROM NEW.real_subtotal OR
          OLD.real_discount_percent IS DISTINCT FROM NEW.real_discount_percent OR
          OLD.shipping_cost IS DISTINCT FROM NEW.shipping_cost OR
          OLD.tax_amount IS DISTINCT FROM NEW.tax_amount OR
          OLD.seller_id IS DISTINCT FROM NEW.seller_id OR
          OLD.created_by IS DISTINCT FROM NEW.created_by OR
          OLD.assigned_to IS DISTINCT FROM NEW.assigned_to
        ) THEN
          _msg := 'Orcamento em status ' || OLD.status ||
                  ' e imutavel. So a transicao de status e permitida; valores e atribuicoes nao podem mudar. Crie um novo orcamento.';
          RAISE EXCEPTION '%', _msg USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      ELSE
        _msg := 'Transicao de status nao permitida: ' || OLD.status || ' para ' || NEW.status ||
                '. Orcamento em status ' || OLD.status || ' so pode ir para converted ou expired.';
        RAISE EXCEPTION '%', _msg USING ERRCODE = '23514';
      END IF;
    END IF;

    _msg := 'Orcamento em status ' || OLD.status ||
            ' e imutavel. Crie um novo orcamento para alterar valores.';
    RAISE EXCEPTION '%', _msg USING ERRCODE = '23514';
  END IF;

  -- P0 #60: matriz de transicao para os demais 8 status de origem, que
  -- antes desta migration nao tinham nenhuma restricao no banco. Espelha
  -- QUOTE_VALID_TRANSITIONS de src/lib/quote-status-config.ts.
  IF OLD.status <> NEW.status THEN
    _valid_transitions := CASE OLD.status
      WHEN 'draft' THEN ARRAY['pending', 'pending_approval', 'sent', 'cancelled']
      WHEN 'pending_approval' THEN ARRAY['draft', 'pending', 'cancelled']
      WHEN 'pending' THEN ARRAY['draft', 'pending_approval', 'sent', 'expired', 'cancelled']
      WHEN 'sent' THEN ARRAY['approved', 'rejected', 'viewed', 'pending', 'expired', 'cancelled']
      WHEN 'viewed' THEN ARRAY['approved', 'rejected', 'pending', 'expired', 'cancelled']
      WHEN 'rejected' THEN ARRAY['draft', 'sent', 'cancelled']
      WHEN 'expired' THEN ARRAY['draft', 'pending', 'sent', 'cancelled']
      WHEN 'cancelled' THEN ARRAY[]::text[]
      ELSE NULL
    END;

    IF _valid_transitions IS NULL OR NOT (NEW.status = ANY (_valid_transitions)) THEN
      _msg := 'Transicao de status nao permitida: ' || OLD.status || ' para ' || NEW.status || '.';
      RAISE EXCEPTION '%', _msg USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
