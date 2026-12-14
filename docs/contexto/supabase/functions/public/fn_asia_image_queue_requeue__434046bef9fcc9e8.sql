CREATE OR REPLACE FUNCTION public.fn_asia_image_queue_requeue(p_queue_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sku text;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  UPDATE asia_image_import_queue
  SET status     = 'pending',
      attempts   = 0,
      last_error = NULL,
      updated_at = NOW()
  WHERE id = p_queue_id
    AND status <> 'done';

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'motivo', 'item_nao_encontrado_ou_concluido');
  END IF;

  SELECT p.sku INTO v_sku
  FROM asia_image_import_queue q
  LEFT JOIN products p ON p.id = q.product_id
  WHERE q.id = p_queue_id;

  RETURN json_build_object('ok', true, 'queue_id', p_queue_id, 'sku', v_sku);
END;
$function$
