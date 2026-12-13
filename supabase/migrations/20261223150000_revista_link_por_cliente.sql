-- Revista: link por cliente (contato do CRM Singu) com registro de aberturas.
--
-- Pedido do dono (2026-12-13): o vendedor precisa saber QUEM abriu a revista, QUANTAS vezes,
-- QUANDO, até que PÁGINA leu e DE ONDE (cidade/UF, celular/computador). Hoje o link é um só
-- por revista (magazines.public_token) e não identifica o destinatário.
--
-- O que esta migration cria:
--   1. magazine_recipient_links        — um link por (revista, contato), código curto e slug da empresa
--   2. magazine_recipient_opens        — cada abertura (sessão de 30 min por aparelho), sem IP
--   3. magazine_recipient_open_network — IP e User-Agent completos, legíveis só por admin
--   4. RPCs: magazine_recipient_link_create / _revoke (vendedor, authenticated)
--            magazine_recipient_open / _progress (públicas: anon + authenticated)
--   5. Whitelist das duas RPCs públicas em fn_auto_revoke_secdef_public_execute e em
--      audit_security_definer_acl — sem isso o event trigger revoga o EXECUTE de anon na criação
--      (foi o que derrubou get_sitemap_public e as RPCs do portal de orçamento).
--
-- Retenção: estas tabelas NÃO entram em magazine_cleanup_all (decisão do dono: histórico de
-- aberturas é permanente). FKs com ON DELETE RESTRICT pelo mesmo motivo.
--
-- Rollback: supabase/rollbacks/20261223150000_rollback.sql

-- ── 0. Whitelist das RPCs públicas (antes de criá-las) ─────────────────────
CREATE OR REPLACE FUNCTION public.fn_auto_revoke_secdef_public_execute()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  obj            record;
  func_name      text;
  func_args      text;
  is_secdef      boolean;
  is_whitelisted boolean;
BEGIN
  FOR obj IN
    SELECT object_type, schema_name, object_identity, objid
    FROM pg_event_trigger_ddl_commands()
    WHERE object_type IN ('function', 'procedure')
      AND schema_name = 'public'
  LOOP
    SELECT p.prosecdef INTO is_secdef
    FROM pg_proc p WHERE p.oid = obj.objid;
    IF NOT is_secdef THEN CONTINUE; END IF;

    SELECT p.proname, pg_get_function_identity_arguments(p.oid)
    INTO func_name, func_args
    FROM pg_proc p WHERE p.oid = obj.objid;

    is_whitelisted := func_name IN (
      -- Super Filtro (catálogo público)
      'fn_super_filtro', 'fn_super_filtro_facets', 'fn_super_filtro_opcoes',
      'fn_super_filtro_price_range', 'fn_super_filtro_product_ids',
      -- Catálogo e navegação
      'fn_get_all_leaf_categories', 'fn_get_product_intelligence_all',
      'fn_get_category_breadcrumb', 'fn_log_search_analytics',
      'get_promo_sales_ranking', 'get_catalog_bestseller_page',
      'fn_get_catalog_page', 'fn_get_product_detail',
      -- Reposição/análise
      'fn_get_reposicao_listing', 'fn_get_reposicao_metrics',
      'fn_get_recent_restocks', 'fn_get_replenishment_stats',
      -- Pipeline vídeo VPS/n8n
      'fn_video_queue_next', 'fn_xbz_enqueue_videos', 'fn_xbz_link_video',
      'fn_asia_link_video', 'fn_video_link_to_products', 'fn_sm_link_video',
      'fn_spot_enqueue_new_videos', 'fn_spot_enqueue_vimeo_eu', 'fn_spot_link_video',
      'fn_spot_vimeo_daily_sync', 'fn_video_link', 'fn_video_queue_old_uid',
      'fn_video_queue_recover_stuck', 'fn_video_queue_update', 'fn_video_retry_errors',
      'fn_video_set_dimensions', 'fn_video_sim_export', 'fn_video_sim_upsert',
      -- Edge functions via anon key
      'fn_check_login_allowed', 'fn_bulk_update_image_dimensions', 'fn_cf_audit_ingest',
      'fn_save_ai_enrichment_results', 'fn_dequeue_ai_enrichment', 'fn_enqueue_ai_enrichment',
      -- MCP KV
      'mcp_kv_get', 'mcp_kv_set', 'mcp_kv_try_lock',
      -- Auth pública
      'submit_quote_response', 'get_quote_token_by_value', 'check_login_rate_limit',
      -- Revista: link por cliente (2026-12-13) — abertura e progresso públicos
      'magazine_recipient_open', 'magazine_recipient_progress',
      -- Color matching
      'fn_match_canonical_color',
      -- *** FAVORITOS — adicionados 2026-06-22 ***
      'get_favorite_list_counts',   -- DEFAULT NULL::uuid; serve calls com e sem _user_id
      'ensure_default_favorite_list',
      -- Meta
      'fn_auto_revoke_secdef_public_execute',
      'fn_revoke_view_write_grants_on_create',
      'audit_security_definer_acl',
      'fn_get_edge_functions_base_url',
      'get_edge_functions_base_url',
      'get_edge_anon_key',
      'get_edge_function_secret'
    );

    IF NOT is_whitelisted THEN
      BEGIN
        IF func_args IS NOT NULL AND func_args != '' THEN
          EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon',
            func_name, func_args
          );
        ELSE
          EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION public.%I() FROM PUBLIC, anon',
            func_name
          );
        END IF;
        RAISE NOTICE 'evt_auto_revoke_secdef: revoked EXECUTE on %.%(%) from PUBLIC, anon',
          'public', func_name, COALESCE(func_args, '');
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'evt_auto_revoke_secdef: could not revoke on %.%(%): %',
          'public', func_name, COALESCE(func_args, ''), SQLERRM;
      END;
    END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.audit_security_definer_acl()
 RETURNS TABLE(function_name text, arguments text, problem text, granted_to text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_catalog'
AS $function$
  WITH defs AS (
    SELECT p.oid, p.proname, pg_get_function_identity_arguments(p.oid) AS args,
           p.proacl,
           (pg_get_function_result(p.oid) = 'trigger') AS is_trigger,
           (p.proname IN (
             'submit_quote_response','get_quote_token_by_value','check_login_rate_limit',
             'magazine_recipient_open','magazine_recipient_progress'
           ) OR (
             p.proname = 'get_quote_token_public'
             AND pg_get_function_identity_arguments(p.oid) = '_token text'
           ) OR (
             p.proname = 'get_sitemap_public'
             AND pg_get_function_identity_arguments(p.oid) = 'p_limit integer, p_offset integer'
           ) OR (
             p.proname = 'request_password_reset'
             AND pg_get_function_identity_arguments(p.oid) = 'p_email text'
           )) AS public_intent,
           (p.proname IN (
             'fn_video_queue_next','fn_xbz_enqueue_videos','fn_xbz_link_video',
             'fn_asia_link_video','fn_video_link_to_products','fn_sm_link_video',
             'fn_spot_enqueue_new_videos','fn_spot_enqueue_vimeo_eu','fn_spot_link_video',
             'fn_spot_vimeo_daily_sync','fn_video_link','fn_video_queue_old_uid',
             'fn_video_queue_recover_stuck','fn_video_queue_update','fn_video_retry_errors',
             'fn_video_set_dimensions','fn_video_sim_export','fn_video_sim_upsert'
           )) AS anon_pipeline,
           (p.proname IN (
             'fn_check_login_allowed','fn_bulk_update_image_dimensions','fn_cf_audit_ingest',
             'fn_save_ai_enrichment_results','fn_dequeue_ai_enrichment','fn_enqueue_ai_enrichment'
           )) AS anon_edge,
           (p.proname IN ('mcp_kv_get','mcp_kv_set','mcp_kv_try_lock')) AS anon_mcp,
           (p.proname IN (
             'fn_super_filtro','fn_super_filtro_facets','fn_super_filtro_opcoes',
             'fn_super_filtro_price_range','fn_super_filtro_product_ids',
             'fn_get_all_leaf_categories','fn_get_product_intelligence_all',
             'fn_get_category_breadcrumb','fn_log_search_analytics',
             'get_promo_sales_ranking','get_catalog_bestseller_page',
             'fn_get_reposicao_listing','fn_get_reposicao_metrics',
             'fn_get_recent_restocks','fn_get_replenishment_stats',
             'fn_match_canonical_color','fn_auto_revoke_secdef_public_execute',
             'fn_revoke_view_write_grants_on_create','audit_security_definer_acl',
             'fn_get_edge_functions_base_url','get_edge_functions_base_url',
             'get_edge_anon_key','get_edge_function_secret','fn_get_color_swatches_batch',
             'fn_get_customization_price','fn_get_product_customization_options',
             'fn_get_similar_products','fn_global_search','fn_rpc_exists'
           ) OR (
             p.proname = 'fn_product_active_for_rls'
             AND pg_get_function_identity_arguments(p.oid) = 'p_id uuid'
           )) AS catalog_intent
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef = true
  ),
  acl_expanded AS (
    SELECT d.oid, d.proname, d.args, d.is_trigger,
           d.public_intent, d.anon_pipeline, d.anon_edge, d.anon_mcp, d.catalog_intent,
           CASE WHEN a.grantee = 0 THEN '-'
                ELSE pg_get_userbyid(a.grantee)
           END AS grantee
    FROM defs d
    LEFT JOIN LATERAL (SELECT (aclexplode(d.proacl)).grantee) a ON true
    WHERE a.grantee IS NOT NULL
      AND (a.grantee = 0 OR EXISTS (SELECT 1 FROM pg_catalog.pg_roles r WHERE r.oid = a.grantee))
  )
  SELECT proname, args, 'PUBLIC has EXECUTE'::text, 'PUBLIC'::text
  FROM acl_expanded
  WHERE grantee = '-'
    AND NOT (public_intent OR catalog_intent OR anon_pipeline OR anon_edge OR anon_mcp)
  UNION ALL
  SELECT proname, args, 'anon has EXECUTE (not in public-intent whitelist)'::text, 'anon'
  FROM acl_expanded
  WHERE grantee = 'anon'
    AND NOT (public_intent OR catalog_intent OR anon_pipeline OR anon_edge OR anon_mcp)
  UNION ALL
  SELECT proname, args, 'trigger function has EXECUTE for authenticated'::text, 'authenticated'
  FROM acl_expanded
  WHERE grantee = 'authenticated' AND is_trigger
  ORDER BY 1, 2;
$function$;

-- ── 1. Tabelas ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.magazine_recipient_links (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  magazine_id      uuid NOT NULL REFERENCES public.magazines(id) ON DELETE RESTRICT,
  owner_id         uuid NOT NULL,
  organization_id  uuid,
  crm_company_id   text,
  company_name     text,
  company_slug     text NOT NULL,
  crm_contact_id   text,
  contact_name     text NOT NULL,
  contact_phone    text,
  contact_email    text,
  code             text NOT NULL UNIQUE,
  first_device_fp  text,
  open_count       integer NOT NULL DEFAULT 0,
  first_opened_at  timestamptz,
  last_opened_at   timestamptz,
  max_page_index   integer,
  revoked_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT magazine_recipient_links_code_format CHECK (code ~ '^[a-z0-9]{10}$'),
  CONSTRAINT magazine_recipient_links_slug_format CHECK (company_slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  CONSTRAINT magazine_recipient_links_contact_name_len CHECK (char_length(contact_name) BETWEEN 1 AND 200)
);
COMMENT ON TABLE public.magazine_recipient_links IS
  'Link da revista por destinatário (contato do CRM Singu). Escrita só via RPC magazine_recipient_link_create/_revoke.';

CREATE UNIQUE INDEX IF NOT EXISTS magazine_recipient_links_one_active_per_contact
  ON public.magazine_recipient_links (magazine_id, crm_contact_id)
  WHERE crm_contact_id IS NOT NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS magazine_recipient_links_magazine_idx ON public.magazine_recipient_links (magazine_id, created_at DESC);
CREATE INDEX IF NOT EXISTS magazine_recipient_links_owner_idx ON public.magazine_recipient_links (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.magazine_recipient_opens (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id         uuid NOT NULL REFERENCES public.magazine_recipient_links(id) ON DELETE RESTRICT,
  magazine_id     uuid NOT NULL,
  opened_at       timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now(),
  device_fp       text,
  is_new_device   boolean NOT NULL DEFAULT false,
  device_type     text NOT NULL DEFAULT 'desconhecido',
  browser         text,
  os              text,
  city            text,
  region          text,
  country         text,
  referer_host    text,
  max_page_index  integer,
  CONSTRAINT magazine_recipient_opens_device_type CHECK (device_type IN ('celular','tablet','computador','desconhecido'))
);
COMMENT ON TABLE public.magazine_recipient_opens IS
  'Cada abertura de um link por destinatário (recarga do mesmo aparelho em até 30 min conta como a mesma abertura). Escrita só via RPC.';
CREATE INDEX IF NOT EXISTS magazine_recipient_opens_link_idx ON public.magazine_recipient_opens (link_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS magazine_recipient_opens_magazine_idx ON public.magazine_recipient_opens (magazine_id, opened_at DESC);

CREATE TABLE IF NOT EXISTS public.magazine_recipient_open_network (
  open_id     uuid PRIMARY KEY REFERENCES public.magazine_recipient_opens(id) ON DELETE RESTRICT,
  ip          text,
  user_agent  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.magazine_recipient_open_network IS
  'IP e User-Agent completos de cada abertura. Leitura só para admin (decisão do dono, 2026-12-13).';

-- ── 2. RLS + grants ─────────────────────────────────────────────────────────
ALTER TABLE public.magazine_recipient_links        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.magazine_recipient_opens        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.magazine_recipient_open_network ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.magazine_recipient_links, public.magazine_recipient_opens,
              public.magazine_recipient_open_network FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.magazine_recipient_links, public.magazine_recipient_opens,
                public.magazine_recipient_open_network TO authenticated;
GRANT ALL ON public.magazine_recipient_links, public.magazine_recipient_opens,
             public.magazine_recipient_open_network TO service_role;

-- Quem vê o link: admin, quem gerou o link e o dono da revista.
DROP POLICY IF EXISTS magazine_recipient_links_read ON public.magazine_recipient_links;
CREATE POLICY magazine_recipient_links_read ON public.magazine_recipient_links
  FOR SELECT TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR owner_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.magazines m
               WHERE m.id = magazine_recipient_links.magazine_id AND m.owner_id = (SELECT auth.uid()))
  );
DROP POLICY IF EXISTS magazine_recipient_links_service_all ON public.magazine_recipient_links;
CREATE POLICY magazine_recipient_links_service_all ON public.magazine_recipient_links
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS magazine_recipient_opens_read ON public.magazine_recipient_opens;
CREATE POLICY magazine_recipient_opens_read ON public.magazine_recipient_opens
  FOR SELECT TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.magazine_recipient_links l
               LEFT JOIN public.magazines m ON m.id = l.magazine_id
               WHERE l.id = magazine_recipient_opens.link_id
                 AND (l.owner_id = (SELECT auth.uid()) OR m.owner_id = (SELECT auth.uid())))
  );
DROP POLICY IF EXISTS magazine_recipient_opens_service_all ON public.magazine_recipient_opens;
CREATE POLICY magazine_recipient_opens_service_all ON public.magazine_recipient_opens
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS magazine_recipient_open_network_admin_read ON public.magazine_recipient_open_network;
CREATE POLICY magazine_recipient_open_network_admin_read ON public.magazine_recipient_open_network
  FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));
DROP POLICY IF EXISTS magazine_recipient_open_network_service_all ON public.magazine_recipient_open_network;
CREATE POLICY magazine_recipient_open_network_service_all ON public.magazine_recipient_open_network
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ── 3. Slug da empresa (nome fantasia → subdomínio) ────────────────────────
CREATE OR REPLACE FUNCTION public.magazine_recipient_slug(p_name text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $$
DECLARE
  v text;
BEGIN
  v := pg_catalog.lower(coalesce(p_name, ''));
  v := pg_catalog.translate(v, 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ', 'aaaaaaeeeeiiiiooooouuuucnyy');
  v := pg_catalog.regexp_replace(v, '[^a-z0-9]+', '-', 'g');
  v := pg_catalog.btrim(v, '-');
  v := pg_catalog.left(v, 40);
  v := pg_catalog.btrim(v, '-');
  IF v = '' THEN
    v := 'cliente';
  END IF;
  -- Subdomínios técnicos que nunca podem ser de cliente.
  IF v IN ('www','api','app','admin','mail','email','smtp','imap','pop','ftp','webmail','cpanel',
           'ns','ns1','ns2','dns','mx','autodiscover','autoconfig','vercel','supabase','r') THEN
    v := v || '-cliente';
  END IF;
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.magazine_recipient_slug(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_slug(text) TO authenticated, service_role;

-- ── 4. RPCs do vendedor ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.magazine_recipient_link_create(
  p_magazine_id     uuid,
  p_crm_company_id  text,
  p_company_name    text,
  p_crm_contact_id  text,
  p_contact_name    text,
  p_contact_phone   text DEFAULT NULL,
  p_contact_email   text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $$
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
$$;
REVOKE EXECUTE ON FUNCTION public.magazine_recipient_link_create(uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_link_create(uuid, text, text, text, text, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.magazine_recipient_link_revoke(p_link_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $$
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
$$;
REVOKE EXECUTE ON FUNCTION public.magazine_recipient_link_revoke(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_link_revoke(uuid) TO authenticated, service_role;

-- ── 5. RPCs públicas (chamadas pelo servidor da Vercel em /api/revista-abrir) ──
-- rls-helper: magazine_recipient_open e magazine_recipient_progress são RPCs públicas intencionais
-- (leitor sem login); estão na whitelist do evt_auto_revoke e de audit_security_definer_acl acima.
-- Público-intencional: o leitor não tem login. Só aceita o código exato de um link ativo de
-- revista publicada. Dados de local/aparelho vêm do servidor da Vercel; quem chamar direto só
-- polui o próprio link (o código é segredo de 10 caracteres). Limite: 300 aberturas/link/dia.
CREATE OR REPLACE FUNCTION public.magazine_recipient_open(
  p_code          text,
  p_slug          text DEFAULT NULL,
  p_device_fp     text DEFAULT NULL,
  p_ip            text DEFAULT NULL,
  p_user_agent    text DEFAULT NULL,
  p_device_type   text DEFAULT NULL,
  p_browser       text DEFAULT NULL,
  p_os            text DEFAULT NULL,
  p_city          text DEFAULT NULL,
  p_region        text DEFAULT NULL,
  p_country       text DEFAULT NULL,
  p_referer_host  text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $$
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
$$;
REVOKE EXECUTE ON FUNCTION public.magazine_recipient_open(text, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_open(text, text, text, text, text, text, text, text, text, text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.magazine_recipient_progress(
  p_code       text,
  p_open_id    uuid,
  p_page_index integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public', 'pg_temp'
AS $$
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
$$;
REVOKE EXECUTE ON FUNCTION public.magazine_recipient_progress(text, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_progress(text, uuid, integer) TO anon, authenticated, service_role;
