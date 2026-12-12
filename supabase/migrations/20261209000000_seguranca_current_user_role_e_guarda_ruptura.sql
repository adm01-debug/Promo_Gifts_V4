-- Migration: 20261209000000_seguranca_current_user_role_e_guarda_ruptura
-- Órfãos de segurança (lote seguranca-2): duas funções do banco sem consumidor no app.
--
-- Rollback: supabase/rollbacks/20261209000000_rollback.sql
-- (devolve EXECUTE a authenticated em current_user_role e recria fn_rupture_by_level sem a guarda.)
--
-- 1) public.current_user_role()
--    Lê o papel de auth.jwt()->'user_metadata'->>'role'. user_metadata é editável pelo PRÓPRIO usuário
--    (supabase.auth.updateUser), então qualquer policy/função futura que usasse esta função permitiria
--    autoescalada de privilégio. Hoje: 0 policies, 0 funções, 0 refs em src/edges/cron (docs/qa/04-PLANO.md,
--    ACH-021). Não se apaga (regra do dono): fica com COMMENT de aviso e EXECUTE só para service_role.
--
-- 2) public.fn_rupture_by_level(text, integer, integer, boolean)
--    SECURITY DEFINER sem guarda de papel, com EXECUTE a authenticated: qualquer vendedor logado lia, via
--    API REST, fornecedor, SKU e valor de estoque em risco de ruptura (a MV mv_stock_rupture_alert tem SELECT
--    revogado de authenticated/anon desde 20261013171045, mas a função DEFINER furava isso).
--    Passa a exigir supervisor ou acima (mesmo padrão de fn_get_rupture_alerts); sem papel devolve zero
--    linhas, sem erro. service_role segue lendo (jobs/edges). Assinatura, colunas e GRANTs inalterados;
--    search_path ganha pg_temp (E066).

-- ---------------------------------------------------------------------------
-- 1) current_user_role: aviso + fecha EXECUTE para o app
-- ---------------------------------------------------------------------------
COMMENT ON FUNCTION public.current_user_role() IS
  'NÃO USAR: lê o papel de user_metadata do JWT, que o próprio usuário pode editar (autoescalada de privilégio). '
  'Para autorização use public.has_role(uid, role) / public.user_roles (SSOT). Sem consumidores (ACH-021); '
  'EXECUTE restrito a service_role em 2026-12-09.';

REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO service_role;

-- ---------------------------------------------------------------------------
-- 2) fn_rupture_by_level: guarda de papel
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_rupture_by_level(
  p_nivel text DEFAULT NULL::text,
  p_limit integer DEFAULT 500,
  p_offset integer DEFAULT 0,
  p_preferred boolean DEFAULT true
)
RETURNS TABLE(
  vss_id uuid, variant_id uuid, supplier_id uuid, supplier_name text, supplier_sku text,
  nivel_alerta text, prioridade integer, score_composto numeric, cobertura_dias numeric,
  lead_time_efetivo integer, ema_diaria numeric, stock_total integer, gap_unidades integer,
  valor_estoque_reais numeric, confidence_level text, anomalia_spike boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    m.vss_id, m.variant_id, m.supplier_id,
    m.supplier_name::text, m.supplier_sku::text,
    m.nivel_alerta::text, m.prioridade::integer,
    m.score_composto, m.cobertura_dias,
    m.lead_time_efetivo, m.ema_diaria, m.stock_total, m.gap_unidades,
    m.valor_estoque_reais, m.confidence_level::text, m.anomalia_spike
  FROM public.mv_stock_rupture_alert m
  WHERE (NOT p_preferred OR m.is_preferred = true)
    AND (
      p_nivel IS NULL AND m.nivel_alerta <> 'OK'
      OR p_nivel IS NOT NULL AND m.nivel_alerta = p_nivel
    )
    -- GUARD: sem papel supervisor+ (ou service_role) devolve zero linhas, como fn_get_rupture_alerts.
    AND (
      (SELECT auth.role()) = 'service_role'
      OR public.is_supervisor_or_above((SELECT auth.uid()))
    )
  -- vss_id como tiebreaker: garante ordenação determinística para LIMIT/OFFSET
  ORDER BY m.prioridade ASC, m.score_composto DESC, m.vss_id ASC
  LIMIT  LEAST(p_limit, 1000)
  OFFSET p_offset;
$$;

REVOKE EXECUTE ON FUNCTION public.fn_rupture_by_level(text, integer, integer, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_rupture_by_level(text, integer, integer, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_rupture_by_level(text, integer, integer, boolean) TO authenticated, service_role;
