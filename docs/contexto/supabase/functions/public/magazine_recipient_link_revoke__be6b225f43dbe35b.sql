CREATE OR REPLACE FUNCTION public.magazine_recipient_link_revoke(p_link_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  UPDATE public.magazine_recipient_links l
  SET revoked_at = pg_catalog.now(), updated_at = pg_catalog.now()
  WHERE l.id = p_link_id
    AND l.revoked_at IS NULL
    AND (public.has_role(v_uid, 'admin'::public.app_role)
         OR l.owner_id = v_uid
         OR EXISTS (SELECT 1 FROM public.magazines m WHERE m.id = l.magazine_id AND m.owner_id = v_uid));
  RETURN FOUND;
END;
$function$
