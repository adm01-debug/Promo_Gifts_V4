CREATE OR REPLACE FUNCTION public.fn_admin_spot_customization_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _by_status   jsonb;
  _raw_last    timestamptz;
  _opt_n       bigint;
  _opt_last    timestamptz;
  _price_n     bigint;
  _price_last  timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer admin' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_object_agg(status, n), '{}'::jsonb), max(last_upd)
    INTO _by_status, _raw_last
    FROM (
      SELECT status::text AS status, count(*) AS n, max(updated_at) AS last_upd
        FROM public.supplier_customization_raw GROUP BY status
    ) s;

  SELECT count(*), max(imported_at) INTO _opt_n, _opt_last
    FROM public.supplier_customization_options_raw;

  SELECT count(*), max(updated_at) INTO _price_n, _price_last
    FROM public.product_customization_prices;

  RETURN jsonb_build_object(
    'raw_by_status', _by_status,
    'raw_last_updated_at', _raw_last,
    'raw_age_days', CASE WHEN _raw_last IS NULL THEN NULL
                         ELSE floor(extract(epoch FROM (now() - _raw_last)) / 86400) END,
    'options_raw_count', _opt_n,
    'options_raw_last_imported_at', _opt_last,
    'prices_count', _price_n,
    'prices_last_updated_at', _price_last
  );
END;
$function$
