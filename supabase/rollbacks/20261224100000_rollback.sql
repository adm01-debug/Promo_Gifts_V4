-- Rollback de 20261224100000_kit_collaborator_access.sql
-- Restaura exatamente o estado anterior das 4 policies, do helper
-- is_kit_collaborator e das 3 funcoes tocadas.
--
-- APLICAR SOMENTE se nenhuma linha de kit_collaborators existir: reverter as
-- policies com colaborador ativo volta a esconder o kit de quem ja comenta nele.

DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM public.kit_collaborators) THEN
    RAISE EXCEPTION 'Rollback blocked: kit_collaborators has rows; revoke collaborator access explicitly first';
  END IF;
END
$guard$;

DROP TRIGGER IF EXISTS trg_custom_kits_guard_owner ON public.custom_kits;
DROP FUNCTION IF EXISTS public.fn_custom_kits_guard_owner();
DROP POLICY IF EXISTS ck_select_collaborator ON public.custom_kits;
DROP POLICY IF EXISTS ck_update_collaborator_edit ON public.custom_kits;

DROP FUNCTION IF EXISTS public.set_custom_kit_favorite(uuid, boolean);
DROP FUNCTION IF EXISTS public.is_kit_editor(uuid, uuid);

CREATE OR REPLACE FUNCTION public.is_kit_collaborator(_kit_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.kit_collaborators WHERE kit_id = _kit_id AND user_id = _user_id);
$function$;

CREATE OR REPLACE FUNCTION public.save_custom_kit_atomic(
  p_request_id uuid,
  p_kit_id uuid,
  p_expected_revision integer,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_kit public.custom_kits%ROWTYPE;
  v_existing_kit_id uuid;
  v_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF p_request_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'request_id and object payload are required' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(COALESCE(p_payload->'items_data', 'null'::jsonb)) <> 'array'
    OR jsonb_typeof(COALESCE(p_payload->'personalization_data', 'null'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'items_data must be an array and personalization_data must be an object'
      USING ERRCODE = '22023';
  END IF;

  IF COALESCE((p_payload->>'kit_quantity')::integer, 0) < 1
    OR COALESCE((p_payload->>'box_price')::numeric, -1) < 0
    OR COALESCE((p_payload->>'items_price')::numeric, -1) < 0
    OR COALESCE((p_payload->>'personalization_price')::numeric, -1) < 0
    OR COALESCE((p_payload->>'total_price')::numeric, -1) < 0
    OR COALESCE((p_payload->>'volume_usage_percent')::numeric, -1) < 0 THEN
    RAISE EXCEPTION 'kit quantity, prices and volume usage must be non-negative (quantity >= 1)'
      USING ERRCODE = '22023';
  END IF;

  SELECT kit_id
    INTO v_existing_kit_id
    FROM public.kit_save_requests
   WHERE request_id = p_request_id
     AND user_id = auth.uid();

  IF v_existing_kit_id IS NOT NULL THEN
    SELECT * INTO v_kit
      FROM public.custom_kits
     WHERE id = v_existing_kit_id
       AND user_id = auth.uid();
    RETURN to_jsonb(v_kit);
  END IF;

  v_status := COALESCE(p_payload->>'status', 'draft');
  IF v_status NOT IN ('draft', 'ready') THEN
    RAISE EXCEPTION 'Kit save accepts only draft or ready status' USING ERRCODE = '22023';
  END IF;

  IF p_kit_id IS NULL THEN
    INSERT INTO public.custom_kits (
      user_id, name, status, kit_type, box_data, items_data, personalization_data,
      kit_quantity, box_price, items_price, personalization_price, total_price,
      volume_usage_percent, color, icon, tag, description, is_favorite, revision
    ) VALUES (
      auth.uid(),
      COALESCE(NULLIF(btrim(p_payload->>'name'), ''), 'Kit sem nome'),
      v_status,
      COALESCE(NULLIF(p_payload->>'kit_type', ''), 'montado'),
      p_payload->'box_data',
      p_payload->'items_data',
      p_payload->'personalization_data',
      (p_payload->>'kit_quantity')::integer,
      (p_payload->>'box_price')::numeric,
      (p_payload->>'items_price')::numeric,
      (p_payload->>'personalization_price')::numeric,
      (p_payload->>'total_price')::numeric,
      (p_payload->>'volume_usage_percent')::numeric,
      COALESCE(NULLIF(p_payload->>'color', ''), '#3B82F6'),
      COALESCE(NULLIF(p_payload->>'icon', ''), 'Package'),
      NULLIF(p_payload->>'tag', ''),
      NULLIF(p_payload->>'description', ''),
      COALESCE((p_payload->>'is_favorite')::boolean, false),
      0
    )
    RETURNING * INTO v_kit;
  ELSE
    IF p_expected_revision IS NULL OR p_expected_revision < 0 THEN
      RAISE EXCEPTION 'expected revision is required to update a kit' USING ERRCODE = '22023';
    END IF;

    UPDATE public.custom_kits
       SET name = COALESCE(NULLIF(btrim(p_payload->>'name'), ''), name),
           status = v_status,
           kit_type = COALESCE(NULLIF(p_payload->>'kit_type', ''), kit_type),
           box_data = p_payload->'box_data',
           items_data = p_payload->'items_data',
           personalization_data = p_payload->'personalization_data',
           kit_quantity = (p_payload->>'kit_quantity')::integer,
           box_price = (p_payload->>'box_price')::numeric,
           items_price = (p_payload->>'items_price')::numeric,
           personalization_price = (p_payload->>'personalization_price')::numeric,
           total_price = (p_payload->>'total_price')::numeric,
           volume_usage_percent = (p_payload->>'volume_usage_percent')::numeric,
           color = COALESCE(NULLIF(p_payload->>'color', ''), color),
           icon = COALESCE(NULLIF(p_payload->>'icon', ''), icon),
           tag = NULLIF(p_payload->>'tag', ''),
           description = NULLIF(p_payload->>'description', ''),
           is_favorite = COALESCE((p_payload->>'is_favorite')::boolean, false),
           revision = revision + 1,
           updated_at = now()
     WHERE id = p_kit_id
       AND user_id = auth.uid()
       AND revision = p_expected_revision
     RETURNING * INTO v_kit;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Kit was changed or is no longer accessible. Reload before saving again.'
        USING ERRCODE = '40001';
    END IF;
  END IF;

  INSERT INTO public.kit_save_requests (request_id, user_id, kit_id)
  VALUES (p_request_id, auth.uid(), v_kit.id);

  RETURN to_jsonb(v_kit);
END;
$$;

REVOKE ALL ON FUNCTION public.save_custom_kit_atomic(uuid, uuid, integer, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_custom_kit_atomic(uuid, uuid, integer, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_custom_kit_pinned(
  _kit_id uuid,
  _is_pinned boolean
)
RETURNS public.custom_kits
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  _actor_id uuid := auth.uid();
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

  -- Serialise all pin changes for one owner before unpinning any row.
  PERFORM pg_advisory_xact_lock(hashtextextended(_actor_id::text || ':custom-kit-pin', 0));

  SELECT *
  INTO _kit
  FROM public.custom_kits
  WHERE id = _kit_id
    AND user_id = _actor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kit not found or not owned by the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  IF _is_pinned THEN
    UPDATE public.custom_kits
    SET is_pinned = false
    WHERE user_id = _actor_id
      AND is_pinned
      AND id <> _kit_id;
  END IF;

  UPDATE public.custom_kits
  SET is_pinned = _is_pinned
  WHERE id = _kit_id
    AND user_id = _actor_id
  RETURNING * INTO _kit;

  RETURN _kit;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_custom_kit_pinned(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_custom_kit_pinned(uuid, boolean) TO authenticated;
