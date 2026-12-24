-- Rollback: 20261209060001_spot_removed_sweep_guards_and_admin_rpcs
-- Remove as 3 RPCs admin e a versão com guardas, e recria a fn_mark_removed_from_spot(text[]) ORIGINAL
-- (sem guardas, SECURITY INVOKER, EXECUTE padrão). Atenção: a versão original marca todo o catálogo SPOT
-- como removido se receber lista vazia/parcial — só volte a ela se a tela "Removidos da SPOT" também for
-- revertida. Linhas já marcadas removed_from_api=true NÃO são desfeitas por este rollback.

DROP FUNCTION IF EXISTS public.fn_admin_spot_removed_revert(uuid[]);
DROP FUNCTION IF EXISTS public.fn_admin_spot_removed_list(integer);
DROP FUNCTION IF EXISTS public.fn_admin_spot_removed_sweep(boolean, integer);
DROP FUNCTION IF EXISTS public.fn_mark_removed_from_spot(text[], boolean, numeric);

CREATE OR REPLACE FUNCTION public.fn_mark_removed_from_spot(p_current_skus text[])
RETURNS TABLE(marked_as_removed integer)
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
    v_marked INTEGER;
    v_supplier_id UUID;
BEGIN
    SELECT id INTO v_supplier_id
    FROM suppliers
    WHERE code = 'STRICKER' OR code = 'SPOT'
    LIMIT 1;

    UPDATE variant_supplier_sources
    SET
        removed_from_api = true,
        removed_at = NOW(),
        sync_status = 'removed',
        updated_at = NOW()
    WHERE supplier_id = v_supplier_id
      AND supplier_sku != ALL(p_current_skus)
      AND removed_from_api = false;

    GET DIAGNOSTICS v_marked = ROW_COUNT;

    RETURN QUERY SELECT v_marked;
END;
$$;
