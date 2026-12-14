CREATE OR REPLACE FUNCTION public.magazine_recipient_progress(p_code text, p_open_id uuid, p_page_index integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_link_id uuid;
BEGIN
  IF p_code IS NULL OR p_code !~ '^[a-z0-9]{10}$' OR p_open_id IS NULL
     OR p_page_index IS NULL OR p_page_index < 0 OR p_page_index > 10000 THEN
    RETURN false;
  END IF;
  UPDATE public.magazine_recipient_opens o
  SET max_page_index = GREATEST(coalesce(o.max_page_index, 0), p_page_index),
      last_seen_at = pg_catalog.now()
  FROM public.magazine_recipient_links l
  WHERE o.id = p_open_id AND l.id = o.link_id AND l.code = p_code AND l.revoked_at IS NULL
  RETURNING l.id INTO v_link_id;
  IF v_link_id IS NULL THEN
    RETURN false;
  END IF;
  UPDATE public.magazine_recipient_links
  SET max_page_index = GREATEST(coalesce(max_page_index, 0), p_page_index), updated_at = pg_catalog.now()
  WHERE id = v_link_id;
  RETURN true;
END;
$function$
