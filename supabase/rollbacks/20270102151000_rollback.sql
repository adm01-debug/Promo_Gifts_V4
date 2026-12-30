-- Rollback de 20270102151000_sem_link_publico_e_leitura_do_catalogo.sql
-- Devolve as permissoes e politicas lidas em producao em 29/12/2026. Link que estava ativo continua vencido.
BEGIN;
SET LOCAL lock_timeout = '5s';

DELETE FROM public.esteira_rpcs_protegidas WHERE motivo = 'link publico retirado (20270102151000)';

-- 0) gatilho de fornecedor preferido: volta ao corpo que a producao tinha (texto da 20260513000000; no ar ele tem
--    fim de linha do Windows). Poder de dono e caminho de busca continuam os da 20270102145100, que e o estado em
--    que este gatilho fica: sem eles o desfazer devolveria uma funcao mais exposta do que a producao ja tem.
REVOKE ALL ON FUNCTION public.trg_fn_update_preferred_on_stock_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_fn_update_preferred_on_stock_change() TO postgres, service_role;

-- o corpo volta ao texto de producao; poder de dono e caminho de busca sao repostos no fim deste arquivo
CREATE OR REPLACE FUNCTION public.trg_fn_update_preferred_on_stock_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- Só atualiza se quantidade, is_active ou removed_from_api mudaram
    IF TG_OP = 'UPDATE' AND (
        OLD.quantity IS DISTINCT FROM NEW.quantity OR
        OLD.is_active IS DISTINCT FROM NEW.is_active OR
        COALESCE(OLD.removed_from_api, FALSE) IS DISTINCT FROM COALESCE(NEW.removed_from_api, FALSE)
    ) THEN
        PERFORM update_preferred_suppliers(NEW.variant_id);
    END IF;
    
    IF TG_OP = 'INSERT' THEN
        PERFORM update_preferred_suppliers(NEW.variant_id);
    END IF;
    
    RETURN NEW;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.trg_fn_update_preferred_on_stock_change() TO postgres, service_role;

-- 1) orcamento e kit
GRANT INSERT, UPDATE, DELETE ON public.quote_approval_tokens TO authenticated, service_role;
GRANT INSERT, UPDATE, DELETE ON public.kit_share_tokens TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_quote_approval_summary(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_quote_public_by_token(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_quote_public_portal(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_quote_token_by_value(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_quote_token_public(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_quote_approval_viewed(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_quote_token_viewed(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_quote_viewed(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sign_quote_public(text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) TO service_role;
COMMENT ON TABLE public.quote_approval_tokens IS
  'Migrado do Lovable em 2026-05-22 (Lote A). Tokens públicos com assinatura eletrônica MP 2.200-2/2001.';
COMMENT ON TABLE public.kit_share_tokens IS
  'LEGADO (catalogado 2026-12-09, mantido, nao apagar): Nenhum no app (0 ocorrências em src/ e edges). No banco: record_public_token_failure expira tokens ativos (baseline:69756) e os gatilhos trg_owner__kit_share_tokens__seller_id, trg_validate_kit_share_token_status e trg_dispatch_webhook_kit_share… || Anterior: Migrado do Lovable em 2026-05-22 (Lote C). Tokens públicos de compartilhamento de kits customizados.';

-- 2) revista, colecao, favoritos e comparacao: o link publico NAO volta (ordem do dono, 29/12). Quem tem
--    login e o servidor voltam a executar; a visitante sem login fica fora, agora e sempre.
GRANT EXECUTE ON FUNCTION public.magazine_recipient_open(text, text, text, text, text, text, text, text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_progress(text, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_link_create(uuid, text, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.magazine_recipient_link_revoke(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_colecao_publica(text) TO authenticated;  -- medido 29/12: producao ja nega a visitante

-- as quatro regras do link publico ficam fora do desfazer (religariam o link):
-- DROP POLICY IF EXISTS collections_anon_shared_view ON public.collections;
-- CREATE POLICY collections_anon_shared_view ON public.collections FOR SELECT TO anon
--   USING ((is_public = true) AND (share_token IS NOT NULL) AND ((share_expires_at IS NULL) OR (share_expires_at > now())));
-- DROP POLICY IF EXISTS anon_read_public_collection_products ON public.collection_products;
-- CREATE POLICY anon_read_public_collection_products ON public.collection_products FOR SELECT TO anon
--   USING (EXISTS (SELECT 1 FROM public.collections c
--                   WHERE ((c.id = collection_products.collection_id) AND (c.is_public = true) AND (c.share_token IS NOT NULL)
--                     AND ((c.share_expires_at IS NULL) OR (c.share_expires_at > now())))));
-- DROP POLICY IF EXISTS fl_anon_select_via_token ON public.favorite_lists;
-- CREATE POLICY fl_anon_select_via_token ON public.favorite_lists FOR SELECT TO anon
--   USING ((shared_token IS NOT NULL) AND ((shared_expires_at IS NULL) OR (shared_expires_at > now())) AND (is_archived = false));
-- DROP POLICY IF EXISTS fi_anon_via_shared_list ON public.favorite_items;
-- CREATE POLICY fi_anon_via_shared_list ON public.favorite_items FOR SELECT TO anon
--   USING (EXISTS (SELECT 1 FROM public.favorite_lists l
--                   WHERE ((l.id = favorite_items.list_id) AND (l.shared_token IS NOT NULL)
--                     AND ((l.shared_expires_at IS NULL) OR (l.shared_expires_at > now())) AND (l.is_archived = false))));

DROP POLICY IF EXISTS collection_items_select ON public.collection_items;
CREATE POLICY collection_items_select ON public.collection_items FOR SELECT TO public
  USING ((EXISTS (SELECT 1 FROM public.collections
                   WHERE ((collections.id = collection_items.collection_id) AND (collections.user_id = (SELECT (SELECT auth.uid()))))))
      OR (EXISTS (SELECT 1 FROM public.collections c
                   WHERE ((c.id = collection_items.collection_id) AND (c.is_public = true) AND (c.share_token IS NOT NULL)
                     AND ((c.share_expires_at IS NULL) OR (c.share_expires_at > now()))))));
DROP POLICY IF EXISTS collection_products_select ON public.collection_products;
CREATE POLICY collection_products_select ON public.collection_products FOR SELECT TO authenticated
  USING ((EXISTS (SELECT 1 FROM public.collections c
                   WHERE ((c.id = collection_products.collection_id) AND ((c.user_id = (SELECT (SELECT auth.uid())))
                     OR (c.is_public = true) OR (c.share_token IS NOT NULL)))))
      OR public.is_supervisor_or_above((SELECT (SELECT auth.uid()))));
DROP POLICY IF EXISTS users_select_own_comparisons ON public.user_comparisons;
CREATE POLICY users_select_own_comparisons ON public.user_comparisons FOR SELECT TO public
  USING (((is_public = true) AND (share_token IS NOT NULL) AND ((share_expires_at IS NULL) OR (share_expires_at > now())))
      OR ((SELECT (SELECT auth.uid())) = user_id));

-- 3) variantes e novidades: a visitante sem login NAO volta a ler (ordem do dono: catalogo sem link publico)
-- -- 3) variantes e novidades
-- REVOKE SELECT ON TABLE public.product_variants FROM anon;
-- GRANT SELECT (id, product_id, sku, name, color_id, color_code, color_name, color_hex, size_id, size_code, capacity_ml,
--               stock_quantity, images, selected_thumbnail, is_active, promo_code) ON TABLE public.product_variants TO anon;
-- -- so a vitrine: em producao o visitante le por coluna (medido 29/12 22h), nao a tabela inteira
-- REVOKE SELECT (supplier_sku, "CodigoXbz", supplier_external_id, last_sync_supplier_id, attributes, sku_promo)
--   ON TABLE public.product_variants FROM anon;
-- REVOKE SELECT ON TABLE public.product_novelties FROM anon;
-- GRANT SELECT (id, product_id, detected_at, expires_at, is_active, is_highlighted, created_at, updated_at) ON TABLE public.product_novelties TO anon;
-- REVOKE SELECT ON TABLE public.v_compras_catalogo, public.v_compras_precos_faixa FROM anon;
GRANT SELECT ON TABLE public.v_compras_catalogo, public.v_compras_precos_faixa TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_product_variants_with_prices(uuid, integer) TO authenticated, service_role;

-- 4) preparacao do catalogo
DROP POLICY IF EXISTS pad_authenticated_read ON public.produtos_padronizacao;
CREATE POLICY pad_authenticated_read ON public.produtos_padronizacao FOR SELECT TO authenticated USING (true);  -- medido 29/12: producao so para quem entrou
DROP POLICY IF EXISTS pad_var_authenticated_read ON public.produtos_padronizacao_variantes;
CREATE POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes FOR SELECT TO authenticated USING (true);  -- medido 29/12: producao so para quem entrou
GRANT SELECT ON TABLE public.vw_somarcas_materials, public.vw_spot_price_alerts, public.vw_xbz_produtos_sem_imagem TO authenticated;

-- a verificacao periodica volta ao texto de antes (md5 a8cbe189cc187049abd4841f1566f124)
CREATE OR REPLACE FUNCTION public.fn_verify_anon_catalog_grants()
 RETURNS TABLE(object_name text, object_kind text, issue text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- (1) Views/tabelas que DEVEM ter anon SELECT
  RETURN QUERY
  WITH req(sch, nm) AS (VALUES
    -- Views DEFINER (catálogo principal)
    ('public','v_products_public'),('public','v_suppliers_public'),
    ('public','v_variant_sale_prices_public'),
    ('public','v_tabela_preco_gravacao_oficial_public'),
    -- 9 views _public
    ('public','v_color_nuances_public'),('public','v_kit_component_media_public'),
    ('public','v_kit_component_print_areas_public'),
    ('public','v_personalization_techniques_public'),
    ('public','v_print_area_techniques_public'),('public','v_product_compositions_public'),
    ('public','v_product_properties_public'),('public','v_product_tags_public'),
    ('public','v_tags_public'),
    -- Matviews cross-schema
    ('public','mv_product_compositions'),
    ('internal','mv_product_leaf_category'),('analytics','mv_product_compositions'),
    -- Tabelas de catálogo (não sensíveis)
    ('public','categories'),('public','collection_products'),('public','collections'),
    ('public','color_groups'),('public','color_synonym_map'),('public','color_variations'),
    ('public','content_articles'),('public','favorite_item_reactions'),
    ('public','favorite_items'),('public','favorite_lists'),('public','kit_typical_dims'),
    ('public','material_types'),
    ('public','print_area_techniques'),('public','product_ai_content'),
    ('public','product_attributes'),('public','product_badge_definitions'),
    ('public','product_commemorative_dates'),('public','product_fiscal'),
    ('public','product_kit_components'),('public','product_materials'),
    ('public','product_novelties'),('public','product_physical'),('public','product_seo'),
    ('public','product_supply'),('public','product_variants'),
    ('public','produto_ramo_atividade'),('public','ramo_atividade'),
    ('public','ramo_atividade_filho'),('public','spot_typecode_map'),
    ('public','supplier_sub_brands'),('public','system_kill_switches'),
    ('public','tabela_preco_gravacao_oficial_faixa'),  -- faixa de preço de venda OK
    ('public','tecnicas_gravacao'),('public','video_sim_results'),
    ('public','color_nuances'),('public','kit_component_print_areas'),
    ('public','personalization_techniques'),('public','product_properties'),
    ('public','tags'),('public','product_tags')
  )
  SELECT req.sch||'.'||req.nm, 'table/view'::text, 'FALTA anon SELECT'::text
  FROM req
  WHERE to_regclass(req.sch||'.'||req.nm) IS NULL
     OR NOT has_table_privilege('anon', (req.sch||'.'||req.nm)::regclass, 'SELECT');

  -- (2) Funções com anon EXECUTE obrigatório
  RETURN QUERY
  SELECT 'public.'||v.fn, 'function'::text, 'FALTA anon EXECUTE'::text
  FROM (VALUES ('fn_super_filtro'),('fn_super_filtro_facets'),('fn_super_filtro_price_range'),
               ('fn_global_search'),('get_catalog_bestseller_page'),
               ('fn_product_active_for_rls')) v(fn)  -- NOVO v3
  WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname=v.fn AND pronamespace='public'::regnamespace)
    AND NOT has_function_privilege('anon',
          (SELECT oid FROM pg_proc WHERE proname=v.fn AND pronamespace='public'::regnamespace LIMIT 1),'EXECUTE');

  -- (3) Tabelas SENSÍVEIS que NÃO podem ter anon SELECT
  RETURN QUERY
  SELECT 'public.'||v.nm, 'table'::text, 'VAZAMENTO: anon SELECT em tabela sensível'::text
  FROM (VALUES ('variant_supplier_sources'),('markup_configurations'),('user_organizations'),
               ('quotes'),('quote_items'),
               ('products'),('suppliers'),   -- custo/credenciais
               ('tabela_preco_gravacao_oficial'))  -- NOVO v3: custo_setup/markup
             v(nm)
  WHERE to_regclass('public.'||v.nm) IS NOT NULL
    AND has_table_privilege('anon', ('public.'||v.nm)::regclass, 'SELECT');

  -- (4) pg_stat_statements NÃO pode ter anon SELECT (information disclosure de queries)
  RETURN QUERY
  SELECT 'extensions.pg_stat_statements', 'system_view'::text,
         'VAZAMENTO: anon lê queries SQL internas'::text
  WHERE has_table_privilege('anon', 'extensions.pg_stat_statements'::regclass, 'SELECT');

  -- (5) Funções sensíveis que NÃO devem ter anon EXECUTE
  RETURN QUERY
  SELECT 'public.get_promo_sales_ranking', 'function'::text,
         'VAZAMENTO: anon executa ranking de vendas'::text
  WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname='get_promo_sales_ranking' AND pronamespace='public'::regnamespace)
    AND has_function_privilege('anon',
          (SELECT oid FROM pg_proc WHERE proname='get_promo_sales_ranking' AND pronamespace='public'::regnamespace LIMIT 1),'EXECUTE');

  -- (6) Views críticas devem ser SECURITY DEFINER (security_invoker=false)
  RETURN QUERY
  SELECT 'public.'||v.nm, 'view'::text, 'RISCO: view sensível com security_invoker=true'::text
  FROM (VALUES ('v_products_public'),('v_suppliers_public'),
               ('v_variant_sale_prices_public'),
               ('v_tabela_preco_gravacao_oficial_public'),  -- NOVO v3
               ('v_kit_component_media_public'),('v_kit_component_print_areas_public'),
               ('v_product_compositions_public'),('v_product_properties_public'),
               ('v_product_tags_public')) v(nm)
  WHERE to_regclass('public.'||v.nm) IS NOT NULL
    AND COALESCE((SELECT option_value FROM pg_options_to_table(
        (SELECT reloptions FROM pg_class WHERE relname=v.nm AND relnamespace='public'::regnamespace))
      WHERE option_name='security_invoker'), 'false') = 'true';

  -- (7) NOVO v3: product_variants anon deve ter política com is_active filter
  RETURN QUERY
  SELECT 'public.product_variants', 'rls_policy'::text,
         'RISCO: política anon sem filtro is_active (202 variantes inativas expostas)'::text
  WHERE EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='product_variants'
      AND cmd IN ('SELECT','ALL')
      AND 'anon'=ANY(roles)
      AND qual='true'
  );
END $function$;

NOTIFY pgrst, 'reload schema';

-- os rotulos dos links publicos voltam ao texto de antes (os donos sao os definidos na tabela)
COMMIT;

-- por ultimo, na ordem em que a 20270102145100 poe o gatilho: o CREATE OR REPLACE acima zera estes tres,
-- e os valores do texto que a 20270102145100 descreve dao exatamente o que a producao ja tinha antes dela.
alter function public.trg_fn_update_preferred_on_stock_change() security definer;
alter function public.trg_fn_update_preferred_on_stock_change() set search_path = pg_catalog, public, pg_temp;
