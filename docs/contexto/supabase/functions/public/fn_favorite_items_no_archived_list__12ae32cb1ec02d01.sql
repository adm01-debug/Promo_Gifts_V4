CREATE OR REPLACE FUNCTION public.fn_favorite_items_no_archived_list()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _archived boolean;
BEGIN
  SELECT is_archived INTO _archived
  FROM favorite_lists
  WHERE id = NEW.list_id;

  IF _archived IS TRUE THEN
    RAISE EXCEPTION 'cannot_add_to_archived_list'
      USING HINT = 'The target favorite list is archived. Unarchive it first.',
            ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$
