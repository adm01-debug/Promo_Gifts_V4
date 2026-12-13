-- Rollback de 20261223180000_revista_link_por_cliente.sql
--
-- ATENÇÃO: apaga as tabelas de links por cliente e o histórico de aberturas. O dono decidiu que esse
-- histórico é permanente — antes de rodar, exporte as três tabelas (pg_dump -t) e guarde a cópia.

DROP FUNCTION IF EXISTS public.magazine_recipient_progress(text, uuid, integer);
DROP FUNCTION IF EXISTS public.magazine_recipient_open(text, text, text, text, text, text, text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.magazine_recipient_link_revoke(uuid);
DROP FUNCTION IF EXISTS public.magazine_recipient_link_create(uuid, text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.magazine_recipient_slug(text);

DROP TABLE IF EXISTS public.magazine_recipient_open_network;
DROP TABLE IF EXISTS public.magazine_recipient_opens;
DROP TABLE IF EXISTS public.magazine_recipient_links;

-- Whitelists voltam ao estado anterior (definição viva em produção em 2026-12-13).
CREATE OR REPLACE FUNCTION public.fn_auto_revoke_secdef_public_execute()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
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
             'submit_quote_response','get_quote_token_by_value','check_login_rate_limit'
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
