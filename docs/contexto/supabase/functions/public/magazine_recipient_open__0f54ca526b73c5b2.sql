CREATE OR REPLACE FUNCTION public.magazine_recipient_open(p_code text, p_slug text DEFAULT NULL::text, p_device_fp text DEFAULT NULL::text, p_ip text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text, p_device_type text DEFAULT NULL::text, p_browser text DEFAULT NULL::text, p_os text DEFAULT NULL::text, p_city text DEFAULT NULL::text, p_region text DEFAULT NULL::text, p_country text DEFAULT NULL::text, p_referer_host text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_link       public.magazine_recipient_links;
  v_mag        public.magazines;
  v_open_id    uuid;
  v_fp         text := NULLIF(pg_catalog.left(pg_catalog.btrim(p_device_fp), 128), '');
  v_new_device boolean := false;
  v_first      boolean;
  v_type       text := CASE WHEN p_device_type IN ('celular','tablet','computador') THEN p_device_type ELSE 'desconhecido' END;
BEGIN
  IF p_code IS NULL OR p_code !~ '^[a-z0-9]{10}$' THEN
    RETURN pg_catalog.jsonb_build_object('status', 'invalid');
  END IF;

  SELECT * INTO v_link FROM public.magazine_recipient_links WHERE code = p_code AND revoked_at IS NULL;
  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'invalid');
  END IF;
  IF p_slug IS NOT NULL AND p_slug <> '' AND p_slug <> v_link.company_slug THEN
    RETURN pg_catalog.jsonb_build_object('status', 'invalid');
  END IF;

  SELECT * INTO v_mag FROM public.magazines WHERE id = v_link.magazine_id;
  IF NOT FOUND OR v_mag.deleted_at IS NOT NULL OR v_mag.status IS DISTINCT FROM 'published'
     OR v_mag.public_token IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'unavailable');
  END IF;

  -- Recarga do mesmo aparelho em até 30 min = mesma abertura.
  IF v_fp IS NOT NULL THEN
    UPDATE public.magazine_recipient_opens o
    SET last_seen_at = pg_catalog.now()
    WHERE o.id = (SELECT o2.id FROM public.magazine_recipient_opens o2
                  WHERE o2.link_id = v_link.id AND o2.device_fp = v_fp
                    AND o2.last_seen_at > pg_catalog.now() - interval '30 minutes'
                  ORDER BY o2.last_seen_at DESC LIMIT 1)
    RETURNING o.id INTO v_open_id;
  END IF;

  IF v_open_id IS NULL THEN
    IF (SELECT pg_catalog.count(*) FROM public.magazine_recipient_opens
        WHERE link_id = v_link.id AND opened_at > pg_catalog.now() - interval '1 day') >= 300 THEN
      RETURN pg_catalog.jsonb_build_object('status', 'ok', 'public_token', v_mag.public_token,
        'open_id', NULL, 'magazine_id', v_mag.id);
    END IF;

    v_first := v_link.open_count = 0;
    v_new_device := v_fp IS NOT NULL AND v_link.first_device_fp IS NOT NULL
                    AND v_fp <> v_link.first_device_fp
                    AND NOT EXISTS (SELECT 1 FROM public.magazine_recipient_opens
                                    WHERE link_id = v_link.id AND device_fp = v_fp);

    INSERT INTO public.magazine_recipient_opens (
      link_id, magazine_id, device_fp, is_new_device, device_type, browser, os,
      city, region, country, referer_host)
    VALUES (
      v_link.id, v_mag.id, v_fp, v_new_device, v_type,
      NULLIF(pg_catalog.left(p_browser, 60), ''), NULLIF(pg_catalog.left(p_os, 60), ''),
      NULLIF(pg_catalog.left(p_city, 120), ''), NULLIF(pg_catalog.left(p_region, 60), ''),
      NULLIF(pg_catalog.left(p_country, 8), ''), NULLIF(pg_catalog.left(p_referer_host, 200), ''))
    RETURNING id INTO v_open_id;

    INSERT INTO public.magazine_recipient_open_network (open_id, ip, user_agent)
    VALUES (v_open_id, NULLIF(pg_catalog.left(p_ip, 64), ''), NULLIF(pg_catalog.left(p_user_agent, 500), ''));

    UPDATE public.magazine_recipient_links
    SET open_count = open_count + 1,
        first_opened_at = coalesce(first_opened_at, pg_catalog.now()),
        last_opened_at = pg_catalog.now(),
        first_device_fp = coalesce(first_device_fp, v_fp),
        updated_at = pg_catalog.now()
    WHERE id = v_link.id;

    IF v_first OR v_new_device THEN
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (
        v_link.owner_id,
        CASE WHEN v_first THEN '📖 Cliente abriu a revista' ELSE '📲 Revista aberta em outro aparelho' END,
        v_link.contact_name || coalesce(' (' || v_link.company_name || ')', '')
          || CASE WHEN v_first THEN ' abriu ' ELSE ' teve a revista aberta em um aparelho novo: ' END
          || '"' || coalesce(v_mag.title, 'revista') || '"'
          || coalesce(' — ' || NULLIF(pg_catalog.concat_ws('/', NULLIF(p_city, ''), NULLIF(p_region, '')), ''), ''),
        'info', 'magazines',
        '/magazine?quem-abriu=' || v_mag.id::text,
        pg_catalog.jsonb_build_object('magazine_id', v_mag.id, 'link_id', v_link.id, 'open_id', v_open_id));
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object('status', 'ok', 'public_token', v_mag.public_token,
    'open_id', v_open_id, 'magazine_id', v_mag.id);
END;
$function$
