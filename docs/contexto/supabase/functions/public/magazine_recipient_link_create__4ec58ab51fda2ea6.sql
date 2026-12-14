CREATE OR REPLACE FUNCTION public.magazine_recipient_link_create(p_magazine_id uuid, p_crm_company_id text, p_company_name text, p_crm_contact_id text, p_contact_name text, p_contact_phone text DEFAULT NULL::text, p_contact_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid   uuid := auth.uid();
  v_mag   public.magazines;
  v_link  public.magazine_recipient_links;
  v_code  text;
  v_try   integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_contact_name IS NULL OR pg_catalog.btrim(p_contact_name) = '' THEN
    RAISE EXCEPTION 'contact_name_required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_mag FROM public.magazines WHERE id = p_magazine_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'magazine_not_found' USING ERRCODE = 'P0002';
  END IF;
  -- Mesma regra de visibilidade de magazines_select.
  IF NOT (
    public.has_role(v_uid, 'admin'::public.app_role)
    OR v_mag.owner_id = v_uid
    OR (v_mag.organization_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.organization_members om
          WHERE om.organization_id = v_mag.organization_id AND om.user_id = v_uid))
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_mag.status IS DISTINCT FROM 'published' OR v_mag.public_token IS NULL THEN
    RAISE EXCEPTION 'magazine_not_published' USING ERRCODE = '22023';
  END IF;

  -- Um link ativo por contato e revista: reenviar devolve o mesmo link.
  IF p_crm_contact_id IS NOT NULL AND pg_catalog.btrim(p_crm_contact_id) <> '' THEN
    SELECT * INTO v_link FROM public.magazine_recipient_links
    WHERE magazine_id = p_magazine_id AND crm_contact_id = p_crm_contact_id AND revoked_at IS NULL;
    IF FOUND THEN
      RETURN pg_catalog.jsonb_build_object('id', v_link.id, 'code', v_link.code,
        'company_slug', v_link.company_slug, 'reused', true);
    END IF;
  END IF;

  LOOP
    v_try := v_try + 1;
    v_code := pg_catalog.substr(pg_catalog.md5(gen_random_uuid()::text), 1, 10);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.magazine_recipient_links WHERE code = v_code);
    IF v_try >= 5 THEN
      RAISE EXCEPTION 'code_generation_failed' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  INSERT INTO public.magazine_recipient_links (
    magazine_id, owner_id, organization_id, crm_company_id, company_name, company_slug,
    crm_contact_id, contact_name, contact_phone, contact_email, code)
  VALUES (
    p_magazine_id, v_uid, v_mag.organization_id,
    NULLIF(pg_catalog.btrim(p_crm_company_id), ''),
    NULLIF(pg_catalog.left(pg_catalog.btrim(p_company_name), 200), ''),
    public.magazine_recipient_slug(coalesce(NULLIF(pg_catalog.btrim(p_company_name), ''), p_contact_name)),
    NULLIF(pg_catalog.btrim(p_crm_contact_id), ''),
    pg_catalog.left(pg_catalog.btrim(p_contact_name), 200),
    NULLIF(pg_catalog.left(pg_catalog.btrim(p_contact_phone), 40), ''),
    NULLIF(pg_catalog.left(pg_catalog.btrim(p_contact_email), 200), ''),
    v_code)
  RETURNING * INTO v_link;

  RETURN pg_catalog.jsonb_build_object('id', v_link.id, 'code', v_link.code,
    'company_slug', v_link.company_slug, 'reused', false);
END;
$function$
