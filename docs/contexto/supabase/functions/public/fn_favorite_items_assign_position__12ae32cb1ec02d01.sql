CREATE OR REPLACE FUNCTION public.fn_favorite_items_assign_position()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.position IS NULL THEN
    -- Serialize concurrent inserts to the same list by locking the parent list row.
    PERFORM 1 FROM favorite_lists WHERE id = NEW.list_id FOR UPDATE;
    SELECT COALESCE(MAX(position), -1) + 1
      INTO NEW.position
      FROM favorite_items
     WHERE list_id = NEW.list_id;
  END IF;
  RETURN NEW;
END;
$function$
