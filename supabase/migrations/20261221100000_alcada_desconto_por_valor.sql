-- Renumerada de 20261205210000 para 20261221100000: a numeracao original e anterior a
-- 20261220180000, ultima migration ja na main, e seria aplicada fora de ordem.
-- Rollback: supabase/rollbacks/20261221100000_rollback.sql
-- L95: a alcada de desconto por valor nunca existiu no sistema.
-- A coluna seller_discount_limits.approval_required_above foi criada fora do fluxo de
-- migration e esta em 10.00 nas 86 linhas, sem semantica definida (o codigo nunca a le).
-- Reinterpreta-la como reais faria todo desconto acima de R$ 10 exigir aprovacao de uma vez,
-- quebrando orcamentos em andamento. A alcada por valor ganha coluna propria, opt-in:
-- NULL = sem teto em reais (comportamento atual preservado byte a byte).

ALTER TABLE public.seller_discount_limits
  ADD COLUMN IF NOT EXISTS approval_required_above_amount numeric(14,2);

COMMENT ON COLUMN public.seller_discount_limits.approval_required_above_amount IS
  'Valor em reais de desconto a partir do qual o orcamento do vendedor exige aprovacao do coordenador. NULL = sem alcada por valor.';

CREATE OR REPLACE FUNCTION public.fn_quotes_validate_discount_amount()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _seller_id uuid;
  _threshold numeric;
  _amount numeric;
  _has_valid_approval boolean;
BEGIN
  IF NEW.status = 'expired' THEN RETURN NEW; END IF;
  IF current_setting('app.write_source', true) = 'cron_expire' THEN RETURN NEW; END IF;
  IF current_setting('request.jwt.claim.role', true) = 'service_role' THEN RETURN NEW; END IF;
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  _amount := COALESCE(NEW.discount_amount, 0);
  IF _amount <= 0 THEN RETURN NEW; END IF;

  _seller_id := COALESCE(NEW.seller_id, NEW.created_by);
  IF _seller_id IS NULL THEN RETURN NEW; END IF;
  IF public.is_supervisor_or_above(_seller_id) THEN RETURN NEW; END IF;

  SELECT approval_required_above_amount INTO _threshold
  FROM public.seller_discount_limits
  WHERE user_id = _seller_id;

  IF _threshold IS NULL OR _amount <= _threshold THEN RETURN NEW; END IF;
  IF COALESCE(NEW.status, 'draft') = 'pending_approval' THEN RETURN NEW; END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.discount_approval_requests dar
    WHERE dar.quote_id = NEW.id
      AND dar.status = 'approved'
      AND (dar.valid_until IS NULL OR dar.valid_until > now())
      AND dar.quote_snapshot_hash = public.compute_quote_snapshot_hash(NEW.id)
  ) INTO _has_valid_approval;
  IF _has_valid_approval THEN RETURN NEW; END IF;

  RAISE EXCEPTION
    'Desconto de R$ % acima da alcada por valor de R$ % deste vendedor. Solicite aprovacao ao coordenador antes de salvar.',
    to_char(_amount, 'FM999999990.00'), to_char(_threshold, 'FM999999990.00')
    USING ERRCODE = '23514';
END;
$function$;

COMMENT ON FUNCTION public.fn_quotes_validate_discount_amount() IS
  'L95: exige aprovacao quando o desconto em reais passa da alcada por valor do vendedor (seller_discount_limits.approval_required_above_amount).';

DROP TRIGGER IF EXISTS trg_quotes_validate_discount_amount ON public.quotes;
CREATE TRIGGER trg_quotes_validate_discount_amount
  BEFORE INSERT OR UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_validate_discount_amount();
