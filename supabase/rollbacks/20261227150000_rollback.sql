-- ============================================================================
-- Rollback de 20261227150000_crm_deals_negocio_sem_orcamento.sql
--
-- Devolve crm_deals ao estado anterior. ATENCAO: se ja existir negocio manual
-- (quote_id NULL), o NOT NULL nao pode ser reaplicado e a migration falha de
-- proposito em vez de apagar o registro. Nesse caso o negocio manual precisa
-- ser vinculado a um orcamento ou removido antes, com o dono.
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_crm_deal_preserva_orcamento ON public.crm_deals;
DROP FUNCTION IF EXISTS public.fn_crm_deal_preserva_orcamento_removido();

ALTER TABLE public.crm_deals
  DROP CONSTRAINT IF EXISTS crm_deals_quote_ou_manual_ck;

-- Orfaos impedem o NOT NULL; falha explicita em vez de perda de dado.
DO $$
DECLARE
  v_orfaos bigint;
BEGIN
  SELECT count(*) INTO v_orfaos FROM public.crm_deals WHERE quote_id IS NULL;
  IF v_orfaos > 0 THEN
    RAISE EXCEPTION
      'Rollback abortado: % negocio(s) sem orcamento em crm_deals. Vincule-os a um orcamento ou remova-os antes de reverter.',
      v_orfaos;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.fn_create_crm_deal(text, uuid, text, text, text, text, numeric, text, uuid, uuid);
DROP FUNCTION IF EXISTS public.is_crm_stage(text);

ALTER TABLE public.crm_deals
  DROP COLUMN IF EXISTS quote_deleted_at;

ALTER TABLE public.crm_deals
  DROP CONSTRAINT IF EXISTS crm_deals_quote_id_fkey;

ALTER TABLE public.crm_deals
  ADD CONSTRAINT crm_deals_quote_id_fkey
  FOREIGN KEY (quote_id) REFERENCES public.quotes(id) ON DELETE CASCADE;

-- O indice parcial e a UNIQUE de coluna nao convivem com o mesmo nome de
-- regra: derruba o indice primeiro e so entao recria a constraint.
DROP INDEX IF EXISTS public.crm_deals_quote_id_unique;

ALTER TABLE public.crm_deals
  DROP CONSTRAINT IF EXISTS crm_deals_quote_id_key;

ALTER TABLE public.crm_deals
  ADD CONSTRAINT crm_deals_quote_id_key UNIQUE (quote_id);

ALTER TABLE public.crm_deals
  ALTER COLUMN quote_id SET NOT NULL;

COMMIT;