CREATE OR REPLACE FUNCTION public.fn_dev_public_contract()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  -- WITH ORDINALITY preserva a ordem dos checks definida em fn_assert_public_contract().
  RETURN COALESCE(
    (SELECT jsonb_agg(jsonb_build_object(
              'check_name', c.check_name,
              'status', c.status,
              'detail', c.detail
            ) ORDER BY c.ord)
       FROM public.fn_assert_public_contract() WITH ORDINALITY AS c(check_name, status, detail, ord)),
    '[]'::jsonb
  );
END;
$function$
