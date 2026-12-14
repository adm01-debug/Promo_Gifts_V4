CREATE OR REPLACE FUNCTION public.set_custom_kit_pinned(_kit_id uuid, _is_pinned boolean)
 RETURNS custom_kits
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  _actor_id uuid := auth.uid();
  _owner_id uuid;
  _kit public.custom_kits;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to change a pinned kit'
      USING ERRCODE = '28000';
  END IF;
  IF _kit_id IS NULL THEN
    RAISE EXCEPTION 'A kit id is required'
      USING ERRCODE = '22023';
  END IF;

  -- Dono do kit resolvido sem lock: a posse nao muda (ck_update_* tem WITH CHECK).
  SELECT user_id INTO _owner_id
    FROM public.custom_kits
   WHERE id = _kit_id
     AND (user_id = _actor_id OR public.is_kit_editor(_kit_id, _actor_id));

  IF _owner_id IS NULL THEN
    RAISE EXCEPTION 'Kit not found or not accessible to the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  -- Serializa as mudancas de pin do DONO antes de travar qualquer linha
  -- (evita deadlock entre duas abas fixando kits diferentes do mesmo dono).
  PERFORM pg_advisory_xact_lock(hashtextextended(_owner_id::text || ':custom-kit-pin', 0));

  SELECT *
  INTO _kit
  FROM public.custom_kits
  WHERE id = _kit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kit not found or not accessible to the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  IF _is_pinned THEN
    UPDATE public.custom_kits
    SET is_pinned = false
    WHERE user_id = _owner_id
      AND is_pinned
      AND id <> _kit_id;
  END IF;

  UPDATE public.custom_kits
  SET is_pinned = _is_pinned
  WHERE id = _kit_id
  RETURNING * INTO _kit;

  RETURN _kit;
END;
$function$
