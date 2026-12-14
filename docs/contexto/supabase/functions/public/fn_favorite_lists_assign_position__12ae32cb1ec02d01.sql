CREATE OR REPLACE FUNCTION public.fn_favorite_lists_assign_position()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_max int;
BEGIN
  -- Assign position = current max + 1 for this user, ignoring client-supplied value
  SELECT COALESCE(MAX(position), -1) + 1
    INTO v_max
    FROM public.favorite_lists
   WHERE user_id = NEW.user_id;
  NEW.position := v_max;
  RETURN NEW;
END;
$function$
