CREATE OR REPLACE FUNCTION public.fn_custom_kits_guard_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     AND NOT (OLD.user_id = auth.uid() OR public.is_coord_or_above(auth.uid())) THEN
    RAISE EXCEPTION 'Only the kit owner or the coordination can transfer ownership'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$
