CREATE OR REPLACE FUNCTION public.set_custom_kit_favorite(_kit_id uuid, _is_favorite boolean)
 RETURNS custom_kits
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  _actor_id uuid := auth.uid();
  _kit public.custom_kits;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to favorite a kit'
      USING ERRCODE = '28000';
  END IF;
  IF _kit_id IS NULL OR _is_favorite IS NULL THEN
    RAISE EXCEPTION 'A kit id and a favorite flag are required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.custom_kits
  SET is_favorite = _is_favorite
  WHERE id = _kit_id
    AND (user_id = _actor_id OR public.is_kit_editor(_kit_id, _actor_id))
  RETURNING * INTO _kit;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kit not found or not accessible to the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  RETURN _kit;
END;
$function$
