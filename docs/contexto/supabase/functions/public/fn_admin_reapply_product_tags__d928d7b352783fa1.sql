CREATE OR REPLACE FUNCTION public.fn_admin_reapply_product_tags(p_limit integer DEFAULT 500, p_after_id uuid DEFAULT NULL::uuid, p_only_empty boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 1000);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  RETURN public.fn_backfill_all_product_tags(v_limit, COALESCE(p_only_empty, false), p_after_id);
END;
$function$
