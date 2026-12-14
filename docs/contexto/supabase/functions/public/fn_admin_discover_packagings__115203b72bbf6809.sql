CREATE OR REPLACE FUNCTION public.fn_admin_discover_packagings(p_min_fit_rating text DEFAULT 'good'::text, p_config_type text DEFAULT 'default'::text, p_only_missing boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'forbidden: only admin can recalculate packaging compatibility'
      USING ERRCODE = '42501';
  END IF;

  IF p_min_fit_rating IS NULL OR p_min_fit_rating NOT IN ('tight', 'good', 'loose') THEN
    RAISE EXCEPTION 'invalid p_min_fit_rating: % (use tight, good or loose)', p_min_fit_rating
      USING ERRCODE = '22023';
  END IF;

  IF p_config_type IS NULL OR p_config_type NOT IN ('default', 'fragile', 'precision', 'bottles') THEN
    RAISE EXCEPTION 'invalid p_config_type: % (use default, fragile, precision or bottles)', p_config_type
      USING ERRCODE = '22023';
  END IF;

  RETURN public.fn_auto_discover_all_compatible_packagings(
    p_min_fit_rating,
    p_config_type,
    COALESCE(p_only_missing, true)
  );
END;
$function$
