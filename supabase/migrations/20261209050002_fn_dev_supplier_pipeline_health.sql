-- Rollback: supabase/rollbacks/20261209050002_rollback.sql
-- Liga fn_site_pipeline_health (XBZ) e fn_sm_pipeline_health (Só Marcas) ao painel /system/status.
--
-- As duas funções são SECURITY DEFINER com EXECUTE só para service_role (a da Só Marcas lê
-- vault.decrypted_secrets) e não tinham nenhum consumidor. Não se expõe nenhuma delas ao front:
-- esta RPC embrulha as duas com guarda de papel dev, no padrão de fn_dev_medallion_health().
-- fn_sm_pipeline_health só informa presença dos segredos ('ok'/ausente), nunca o valor.
-- O id da XBZ é lido de public.suppliers (code = 'XBZ'), sem UUID fixo no código.
-- Cada fornecedor é isolado: erro numa das funções vira {"error": "..."} só naquela chave.

CREATE OR REPLACE FUNCTION public.fn_dev_supplier_pipeline_health()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_xbz_id uuid;
  v_xbz jsonb;
  v_sm jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  SELECT s.id INTO v_xbz_id FROM public.suppliers s WHERE upper(s.code) = 'XBZ' LIMIT 1;

  BEGIN
    IF v_xbz_id IS NULL THEN
      v_xbz := jsonb_build_object('error', 'fornecedor XBZ não encontrado em suppliers');
    ELSE
      v_xbz := public.fn_site_pipeline_health(v_xbz_id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_xbz := jsonb_build_object('error', SQLERRM);
  END;

  BEGIN
    v_sm := public.fn_sm_pipeline_health();
  EXCEPTION WHEN OTHERS THEN
    v_sm := jsonb_build_object('error', SQLERRM);
  END;

  RETURN jsonb_build_object('xbz', v_xbz, 'somarcas', v_sm);
END;
$$;

COMMENT ON FUNCTION public.fn_dev_supplier_pipeline_health() IS
  'Saúde da raspagem por fornecedor (XBZ: fn_site_pipeline_health; Só Marcas: fn_sm_pipeline_health) para /system/status. '
  'Só papel dev (42501 para os demais). As funções embrulhadas seguem EXECUTE só service_role.';

REVOKE ALL ON FUNCTION public.fn_dev_supplier_pipeline_health() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_dev_supplier_pipeline_health() FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_supplier_pipeline_health() TO authenticated, service_role;
