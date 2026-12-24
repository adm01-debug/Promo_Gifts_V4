-- Rollback: 20261209210000_f4c_pedidos_desativacao_fantasmas_refp_asia
-- Move para public._bkp_pdr_f4c_20261209210000 os pedidos de desativacao criados pela migration que ainda estao
-- PENDENTES (marca: requested_by_name = 'F4c fantasmas REFP Asia (20261209210000)'). Nada e apagado: a linha
-- inteira fica na copia de seguranca. Pedido que uma pessoa ja aprovou, executou ou recusou NAO e movido
-- (e historico de decisao); o numero deles sai em NOTICE.

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_pdr_f4c_20261209210000 (
  LIKE public.product_deactivation_requests
);
ALTER TABLE public._bkp_pdr_f4c_20261209210000 ADD COLUMN IF NOT EXISTS guardado_em timestamptz NOT NULL DEFAULT now();
ALTER TABLE public._bkp_pdr_f4c_20261209210000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_pdr_f4c_20261209210000 FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON public._bkp_pdr_f4c_20261209210000 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: so postgres/service_role leem (copia para o rollback).

DO $rb$
DECLARE
  c_marca CONSTANT text := 'F4c fantasmas REFP Asia (20261209210000)';
  v_movidos int; v_decididos int; v_com_token int;
BEGIN
  SELECT count(*) INTO v_decididos FROM public.product_deactivation_requests
   WHERE requested_by_name = c_marca AND status <> 'pending';
  SELECT count(*) INTO v_com_token FROM public.product_deactivation_requests r
   WHERE r.requested_by_name = c_marca AND r.status = 'pending'
     AND EXISTS (SELECT 1 FROM public.product_deactivation_tokens t WHERE t.request_id = r.id);

  WITH mover AS (
    SELECT r.id FROM public.product_deactivation_requests r
     WHERE r.requested_by_name = c_marca AND r.status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM public.product_deactivation_tokens t WHERE t.request_id = r.id)
  ), copia AS (
    INSERT INTO public._bkp_pdr_f4c_20261209210000
      (id, product_id, supplier_id, supplier_reference, product_name, reason, reason_code, requested_by,
       requested_by_name, requested_at, approved_by, approved_by_name, approved_at, rejected_by, rejected_at,
       rejection_reason, executed_at, status, notes, organization_id, created_at, updated_at)
    SELECT r.id, r.product_id, r.supplier_id, r.supplier_reference, r.product_name, r.reason, r.reason_code,
           r.requested_by, r.requested_by_name, r.requested_at, r.approved_by, r.approved_by_name, r.approved_at,
           r.rejected_by, r.rejected_at, r.rejection_reason, r.executed_at, r.status, r.notes, r.organization_id,
           r.created_at, r.updated_at
      FROM public.product_deactivation_requests r JOIN mover m ON m.id = r.id
    RETURNING id
  ), saiu AS (
    -- soft-delete-exempt: o pedido pendente so sai depois de copiado inteiro para _bkp_pdr_f4c_20261209210000
    DELETE FROM public.product_deactivation_requests r USING copia c WHERE r.id = c.id
    RETURNING r.id
  )
  SELECT count(*) INTO v_movidos FROM saiu;

  RAISE NOTICE '[rollback 20261209210000] pedidos pendentes movidos para _bkp_pdr_f4c_20261209210000: %', v_movidos;
  RAISE NOTICE '[rollback 20261209210000] pedidos ja decididos por pessoa (ficam, nao sao movidos): %', v_decididos;
  RAISE NOTICE '[rollback 20261209210000] pedidos pendentes com token (ficam): %', v_com_token;
END
$rb$;
