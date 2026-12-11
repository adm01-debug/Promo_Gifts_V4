CREATE OR REPLACE FUNCTION public.deactivate_products(ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_id  uuid;
  v_res jsonb;
BEGIN
  IF ids IS NULL OR cardinality(ids) = 0 THEN
    RETURN;
  END IF;

  FOR v_id IN SELECT DISTINCT u FROM unnest(ids) AS u WHERE u IS NOT NULL LOOP
    v_res := public.fn_request_product_deactivation(
      v_id,
      'Desativação pedida em lote (deactivate_products)',
      'manual',
      NULL
    );
    IF v_res->>'error' = 'acesso_negado' THEN
      RAISE EXCEPTION 'somente administrador pode pedir a desativação de produto'
        USING ERRCODE = '42501',
              HINT = 'O pedido fica pendente em /admin/descontinuados até um humano aprovar.';
    END IF;
    -- produto_nao_encontrado, produto_ja_inativo e ja_existe_solicitacao_pendente: nada a criar.
  END LOOP;
END;
$function$
