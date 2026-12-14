CREATE OR REPLACE FUNCTION public.move_favorites_to_trash(_item_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer := 0;
BEGIN
  IF _item_ids IS NULL OR array_length(_item_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;
  -- Deleting rows fires trg_fi_soft_delete → fn_favorite_items_soft_delete → trash
  DELETE FROM public.favorite_items
   WHERE id = ANY(_item_ids)
     AND user_id = auth.uid();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
EXCEPTION WHEN OTHERS THEN
  RETURN 0;
END;
$function$
