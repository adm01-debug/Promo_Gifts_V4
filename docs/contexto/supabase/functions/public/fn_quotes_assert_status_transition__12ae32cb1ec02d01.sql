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

  -- GUARD (20261224190000): retorno do Promo Champions (fn_apply_crm_callback
  -- liga a flag e roda como dono). Só estas 3 transições, que a matriz do
  -- usuário não tem; para anon/authenticated nada muda.
  IF pg_catalog.current_setting('promo.quote_status_from_champions', true) = 'on'
     AND current_user NOT IN ('anon', 'authenticated')
     AND (OLD.status, NEW.status) IN (('draft', 'approved'), ('draft', 'rejected'), ('approved', 'rejected')) THEN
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
$function$
