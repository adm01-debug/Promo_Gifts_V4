-- Fixture reduzido para o teste de transições de status de orçamento.
-- Sem dados reais. Reproduz apenas o necessário para exercitar
-- public.fn_quotes_enforce_immutability sobre public.quotes.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number text NOT NULL,
  client_id uuid,
  client_name text NOT NULL,
  created_by uuid,
  assigned_to uuid,
  status text DEFAULT 'draft'::text,
  subtotal numeric(10,2) DEFAULT 0,
  discount_percent numeric(5,2) DEFAULT 0,
  discount_amount numeric(10,2) DEFAULT 0,
  negotiation_markup_percent numeric(5,2) DEFAULT 0,
  real_subtotal numeric(10,2) DEFAULT 0,
  real_discount_percent numeric(5,2) DEFAULT 0,
  shipping_cost numeric(10,2) DEFAULT 0,
  tax_amount numeric(10,2) DEFAULT 0,
  total numeric(10,2) DEFAULT 0,
  seller_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-0000000000aa',
  organization_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-0000000000bb',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Cópia fiel do CHECK de produção (supabase/migrations-snapshot/SCHEMA_LIVE.sql:8940).
ALTER TABLE public.quotes ADD CONSTRAINT valid_quote_status
  CHECK (status = ANY (ARRAY[
    'draft','pending','pending_approval','sent','viewed',
    'approved','converted','rejected','expired','cancelled'
  ]::text[]));

-- Corpo de produção: espelha a migration 20261130015420 (matriz QUOTE_VALID_TRANSITIONS).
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

CREATE TRIGGER trg_quotes_immutability BEFORE UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_enforce_immutability();
