-- Eventos de callback do CRM por orçamento (T-?).
--
-- ESTADO VIVO MEDIDO EM 2026-12-12: public.crm_callback_events JÁ EXISTE e foi criada
-- por outra migration com schema SUPERIOR a esta: em vez de created_at usa received_at
-- (o timestamp real de recebimento do callback, mais correto que o created_at da linha).
-- O original deste arquivo dava CREATE TABLE IF NOT EXISTS com created_at, o que já era
-- no-op silencioso e teria criado índices sobre a coluna errada. Já existem também:
--   crm_callback_events_idempotency_uk (external_quote_id, event_type, occurred_at)
--   idx_ccev_occurred_at, idx_crm_callback_events_type,
--   idx_crm_callback_events_result_received (result, received_at)
--   trg_crm_callback_events_updated_at, RLS on
--   policy "Admins can view crm callback events" (SELECT) + "Service role full access" (ALL)
-- Logo: não recriamos a tabela, não duplicamos índices equivalentes nem a policy de admin.
-- O que FALTAVA de verdade: lookup por orçamento (indexado por external_quote_id) e a
-- policy que permite ao vendedor ver os callbacks dos próprios orçamentos.

-- Lookup por orçamento (histórico de callbacks de um quote específico).
CREATE INDEX IF NOT EXISTS idx_crm_callback_events_quote_id
  ON public.crm_callback_events (external_quote_id, received_at DESC);

ALTER TABLE public.crm_callback_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sellers podem ver callbacks dos seus proprios orcamentos" ON public.crm_callback_events;
CREATE POLICY "Sellers podem ver callbacks dos seus proprios orcamentos"
  ON public.crm_callback_events
  FOR SELECT TO authenticated
  USING (
    external_quote_id IN (
      SELECT id FROM public.quotes WHERE seller_id = auth.uid()
    )
  );

DO $v$
DECLARE
  v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM pg_indexes
   WHERE schemaname='public' AND tablename='crm_callback_events'
     AND indexname='idx_crm_callback_events_quote_id';
  IF v_n = 1 THEN RAISE NOTICE 'OK: indice por orcamento presente';
  ELSE RAISE EXCEPTION 'post-check falhou: idx_crm_callback_events_quote_id ausente'; END IF;

  SELECT count(*) INTO v_n FROM pg_policies
   WHERE schemaname='public' AND tablename='crm_callback_events'
     AND policyname='Sellers podem ver callbacks dos seus proprios orcamentos';
  IF v_n = 1 THEN RAISE NOTICE 'OK: policy de vendedor presente';
  ELSE RAISE EXCEPTION 'post-check falhou: policy de vendedor ausente'; END IF;
END
$v$;
