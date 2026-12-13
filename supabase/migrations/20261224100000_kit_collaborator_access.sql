-- =============================================================================
-- Kit Maker: acesso do colaborador ao kit + RPC oficial de favoritar.
--
-- CAUSA (medida em producao, doufsxqlfjyuvxuezpln, 2026-12-24, so leitura):
--   * kit_collaborators existe e tem UNIQUE (kit_id, user_id) com
--     permission CHECK IN ('view','edit'); kit_comments ja aceita o colaborador
--     ("Owner or collab can comment", "View comments if owner/collab/admin").
--   * public.custom_kits NAO tem nenhuma policy de colaborador: as 4 vivas sao
--     ck_select/update/delete_own_or_coord (user_id = auth.uid() OR
--     is_coord_or_above) e ck_insert_self.
--   * EFEITO MEDIDO: colaborador com permission='edit' comenta num kit que nao
--     consegue SELECT (0 linhas) nem salvar. save_custom_kit_atomic e
--     set_custom_kit_pinned filtram user_id = auth.uid() no WHERE.
--   * kit_collaborators tem 0 linhas em producao: a feature nunca rodou ponta a
--     ponta, por isso o defeito nunca apareceu em log. 72 custom_kits, 0
--     is_favorite=true.
--
-- CORRECAO:
--   1. is_kit_collaborator passa a SECURITY DEFINER. Sem isso a policy nova de
--      custom_kits entraria em recursao infinita (custom_kits -> kit_collaborators
--      -> is_kit_owner -> custom_kits -> ...). Guarda: so responde sobre o
--      proprio usuario, salvo para 'dev'.
--   2. is_kit_editor (nova): colaborador com permission='edit'.
--   3. custom_kits: ck_select_collaborator e ck_update_collaborator_edit
--      (USING e WITH CHECK). DELETE continua exclusivo do dono/coordenacao:
--      colaborador nao apaga kit de terceiro.
--   4. save_custom_kit_atomic e set_custom_kit_pinned aceitam colaborador editor.
--      O pin continua escopado ao DONO do kit (indice unico
--      custom_kits_one_pinned_per_user_idx e por user_id), e o advisory lock
--      usa o dono, nao o chamador, para nao permitir desfixar kit de outro.
--   5. set_custom_kit_favorite (nova RPC): funcao oficial de favoritar um kit.
--      Nao incrementa revision: revision protege o conteudo no save otimista,
--      e um favorito nao pode invalidar uma aba aberta.
--   6. trg_custom_kits_guard_owner: as policies novas, sozinhas, deixariam o
--      colaborador 'edit' trocar user_id e virar dono do kit. Dono e coordenacao
--      continuam podendo transferir, como antes.
--
-- Idempotente. Rollback: supabase/rollbacks/20261224100000_rollback.sql
-- =============================================================================

-- (1) is_kit_collaborator: SECURITY DEFINER + guarda de escopo do chamador.
CREATE OR REPLACE FUNCTION public.is_kit_collaborator(_kit_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
           WHEN _user_id IS NULL THEN false
           WHEN _user_id IS DISTINCT FROM auth.uid()
                AND NOT public.has_role(auth.uid(), 'dev'::public.app_role) THEN false
           ELSE EXISTS (
             SELECT 1 FROM public.kit_collaborators
             WHERE kit_id = _kit_id AND user_id = _user_id
           )
         END;
$function$;

-- (2) is_kit_editor: colaborador com permissao de edicao.
CREATE OR REPLACE FUNCTION public.is_kit_editor(_kit_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
           WHEN _user_id IS NULL THEN false
           WHEN _user_id IS DISTINCT FROM auth.uid()
                AND NOT public.has_role(auth.uid(), 'dev'::public.app_role) THEN false
           ELSE EXISTS (
             SELECT 1 FROM public.kit_collaborators
             WHERE kit_id = _kit_id AND user_id = _user_id AND permission = 'edit'
           )
         END;
$function$;

REVOKE ALL ON FUNCTION public.is_kit_editor(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_kit_editor(uuid, uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.is_kit_editor(uuid, uuid) IS
  'Colaborador do Kit Maker com permission=edit; responde apenas sobre auth.uid() (salvo dev).';

-- (3) Policies de colaborador em custom_kits.
DROP POLICY IF EXISTS ck_select_collaborator ON public.custom_kits;
CREATE POLICY ck_select_collaborator ON public.custom_kits
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (public.is_kit_collaborator(id, (SELECT auth.uid())));

DROP POLICY IF EXISTS ck_update_collaborator_edit ON public.custom_kits;
CREATE POLICY ck_update_collaborator_edit ON public.custom_kits
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (public.is_kit_editor(id, (SELECT auth.uid())))
  WITH CHECK (public.is_kit_editor(id, (SELECT auth.uid())));

-- (4a) save_custom_kit_atomic: colaborador editor tambem salva.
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
       AND (user_id = auth.uid() OR public.is_kit_editor(v_existing_kit_id, auth.uid()));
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
       AND (user_id = auth.uid() OR public.is_kit_editor(p_kit_id, auth.uid()))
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

COMMENT ON FUNCTION public.save_custom_kit_atomic(uuid, uuid, integer, jsonb) IS
  'Kit Maker optimistic save: idempotent by request_id and conflict-safe by revision; accepte dono ou colaborador com permission=edit.';

-- (4b) set_custom_kit_pinned: colaborador editor tambem fixa, sempre escopado ao dono.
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
$function$;

REVOKE ALL ON FUNCTION public.set_custom_kit_pinned(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_custom_kit_pinned(uuid, boolean) TO authenticated;

COMMENT ON FUNCTION public.set_custom_kit_pinned(uuid, boolean) IS
  'Atomically pins or unpins one Kit Maker draft (owner or edit collaborator); serializes concurrent tabs per kit owner.';

-- (5) set_custom_kit_favorite: funcao oficial de favoritar/desfavoritar um kit.
CREATE OR REPLACE FUNCTION public.set_custom_kit_favorite(
  _kit_id uuid,
  _is_favorite boolean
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
$function$;

REVOKE ALL ON FUNCTION public.set_custom_kit_favorite(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_custom_kit_favorite(uuid, boolean) TO authenticated;

COMMENT ON FUNCTION public.set_custom_kit_favorite(uuid, boolean) IS
  'Official Kit Maker favorite switch: owner or edit collaborator; does not bump revision.';

-- (6) Guarda de posse: as policies novas deixariam um colaborador com 'edit'
-- trocar user_id do kit e virar dono dele (WITH CHECK so avalia is_kit_editor,
-- que continua verdadeiro porque a linha de kit_collaborators nao muda).
-- O trigger roda antes de fn_custom_kits_sync_user_id (ordem alfabetica de tgname)
-- e preserva os poderes que a policy ja dava ao dono e a coordenacao.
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
$function$;

REVOKE ALL ON FUNCTION public.fn_custom_kits_guard_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_custom_kits_guard_owner() TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_custom_kits_guard_owner ON public.custom_kits;
CREATE TRIGGER trg_custom_kits_guard_owner
  BEFORE UPDATE ON public.custom_kits
  FOR EACH ROW EXECUTE FUNCTION public.fn_custom_kits_guard_owner();

DO $postcondition$
BEGIN
  IF to_regprocedure('public.is_kit_editor(uuid,uuid)') IS NULL
     OR to_regprocedure('public.set_custom_kit_favorite(uuid,boolean)') IS NULL
     OR NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.is_kit_collaborator(uuid,uuid)'::regprocedure)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                      AND tablename = 'custom_kits' AND policyname = 'ck_select_collaborator')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                      AND tablename = 'custom_kits' AND policyname = 'ck_update_collaborator_edit')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger
                     WHERE tgrelid = 'public.custom_kits'::regclass
                       AND tgname = 'trg_custom_kits_guard_owner')
     OR NOT has_function_privilege('authenticated', 'public.set_custom_kit_favorite(uuid,boolean)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.is_kit_editor(uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Postcondition failed: Kit Maker collaborator access is incomplete';
  END IF;
END
$postcondition$;
