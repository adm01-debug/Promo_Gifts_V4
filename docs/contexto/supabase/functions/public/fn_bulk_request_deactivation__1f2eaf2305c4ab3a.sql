CREATE OR REPLACE FUNCTION public.fn_bulk_request_deactivation(p_product_ids uuid[], p_reason text DEFAULT 'Produto sem estoque — fornecedor retirou do catálogo'::text, p_reason_code text DEFAULT 'discontinued'::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid      uuid := auth.uid();
  v_name     text;
  v_ids      uuid[];
  v_created  int := 0;
  v_skipped  int := 0;
  v_pid      uuid;
  v_p        products%ROWTYPE;
  v_req_ids  uuid[] := '{}';
  v_req_id   uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'nao_autenticado');
  END IF;

  IF NOT public.is_admin_or_above(v_uid) THEN
    RETURN jsonb_build_object('ok', false, 'error',
      'Acesso negado: requer credencial de administrador ou superior');
  END IF;

  IF p_product_ids IS NULL OR COALESCE(array_length(p_product_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'lista_vazia',
      'hint', 'Selecione ao menos um produto.');
  END IF;

  IF array_length(p_product_ids, 1) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'limite_excedido',
      'hint', 'Máximo de 500 produtos por chamada.');
  END IF;

  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'motivo_obrigatorio');
  END IF;

  SELECT COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_name FROM auth.users WHERE id = v_uid;

  SELECT COALESCE(array_agg(DISTINCT x), '{}')
    INTO v_ids FROM unnest(p_product_ids) AS x WHERE x IS NOT NULL;

  FOREACH v_pid IN ARRAY v_ids
  LOOP
    SELECT * INTO v_p FROM products WHERE id = v_pid;
    IF NOT FOUND OR NOT v_p.is_active THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM product_deactivation_requests
       WHERE product_id = v_pid AND status = 'pending'
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO product_deactivation_requests (
      product_id, supplier_id, supplier_reference, product_name,
      reason, reason_code, notes,
      requested_by, requested_by_name, status
    )
    VALUES (
      v_pid, v_p.supplier_id, v_p.supplier_reference, v_p.name,
      btrim(p_reason), COALESCE(NULLIF(btrim(p_reason_code), ''), 'discontinued'), p_notes,
      v_uid, COALESCE(v_name, 'sistema'), 'pending'
    )
    RETURNING id INTO v_req_id;

    v_req_ids := array_append(v_req_ids, v_req_id);
    v_created := v_created + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'ok',          true,
    'criados',     v_created,
    'pulados',     v_skipped,
    'total',       COALESCE(array_length(v_ids, 1), 0),
    'request_ids', to_jsonb(v_req_ids)
  );
END;
$function$
