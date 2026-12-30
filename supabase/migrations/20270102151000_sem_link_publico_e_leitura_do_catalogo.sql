-- O Promo Gifts nao tem link publico, e a leitura do catalogo segue o contrato por coluna.
--
-- Rollback: supabase/rollbacks/20270102151000_rollback.sql
--
-- Decisoes do dono: 10/12/2026 (codigo do fornecedor so nos sistemas internos), 16/12/2026 (custo e restrito) e
-- 27, 28 e 29/12/2026 (orcamento, kit, revista e colecao chegam ao cliente por Champions, Zapp e e-mail, sem link).
-- Nao muda tela, nao apaga dado: links antigos ficam nas tabelas, so para leitura. Reaplicavel.
--
-- 1) Orcamento e kit: as rotinas e as tabelas do link deixam de ser usadas por qualquer credencial da API.
-- 2) Revista, colecao, favoritos e comparacao: o mesmo; a leitura passa a ser so de quem entra no sistema.
-- 3) Variantes e novidades: sem login, so as colunas de vitrine (mesmo desenho da 20261220150000). Coluna nova nasce fechada.
-- 4) Preparacao do catalogo: leitura de supervisor ou acima, como o custo. As esteiras usam o servidor e nao mudam.

SET LOCAL lock_timeout = '5s';

DO $antes$
BEGIN
  IF to_regclass('public.esteira_rpcs_protegidas') IS NULL
     OR to_regprocedure('public.is_supervisor_or_above(uuid)') IS NULL
     OR to_regprocedure('public.fn_verify_anon_catalog_grants()') IS NULL THEN
    RAISE EXCEPTION 'aplique antes a 20270102145100';
  END IF;
END;
$antes$;

-- 0) gatilho de fornecedor preferido: a migration NAO reescreve o corpo dele (o corpo que esta no ar tem ajuste
--    proprio que nao esta no repositorio); garante so que ele existe, antes de mexer nos atributos.
DO $gatilho$
BEGIN
  IF to_regprocedure('public.trg_fn_update_preferred_on_stock_change()') IS NULL THEN
    RAISE EXCEPTION 'trg_fn_update_preferred_on_stock_change ausente: conferir antes de aplicar';
  END IF;
END;
$gatilho$;

alter function public.trg_fn_update_preferred_on_stock_change() security definer;
alter function public.trg_fn_update_preferred_on_stock_change() set search_path = pg_catalog, public, pg_temp;
revoke all on function public.trg_fn_update_preferred_on_stock_change() from public, anon, authenticated;

-- 1) orcamento e kit -------------------------------------------------------------------------------------------------
UPDATE public.quote_approval_tokens SET status = 'expired', updated_at = now() WHERE status = 'active';
UPDATE public.kit_share_tokens SET status = 'expired', updated_at = now() WHERE status = 'active';
REVOKE INSERT, UPDATE, DELETE ON public.quote_approval_tokens FROM PUBLIC, anon, authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE ON public.kit_share_tokens FROM PUBLIC, anon, authenticated, service_role;

DO $rotinas$
DECLARE
  v_rotina text;
BEGIN
  -- do link de orcamento e de kit: nem o servidor usa mais. As duas do kit podem nao existir.
  FOREACH v_rotina IN ARRAY ARRAY[
    'public.create_quote_approval_link(uuid,text,text,integer)', 'public.get_quote_approval_summary(text)',
    'public.get_quote_public_by_token(text)', 'public.get_quote_public_portal(text)',
    'public.get_quote_token_by_value(text)', 'public.get_quote_token_public(text)',
    'public.mark_quote_approval_viewed(text)', 'public.mark_quote_token_viewed(text)', 'public.mark_quote_viewed(text)',
    'public.sign_quote_public(text,text,text,text,text)', 'public.sign_quote_response(text,text,text,text,text,text)',
    'public.submit_quote_response(text,text,text)', 'public.get_kit_public_by_token(text)', 'public.mark_kit_viewed(text)']
  LOOP
    IF to_regprocedure(v_rotina) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', to_regprocedure(v_rotina));
      INSERT INTO public.esteira_rpcs_protegidas (assinatura, motivo)
      VALUES (v_rotina, 'link publico retirado (20270102151000)') ON CONFLICT (assinatura) DO NOTHING;
    END IF;
  END LOOP;
  -- da revista por cliente e da colecao compartilhada: so o servidor, que ja responde "encerrado"
  FOREACH v_rotina IN ARRAY ARRAY[
    'public.magazine_recipient_open(text,text,text,text,text,text,text,text,text,text,text,text)',
    'public.magazine_recipient_progress(text,uuid,integer)',
    'public.magazine_recipient_link_create(uuid,text,text,text,text,text,text)',
    'public.magazine_recipient_link_revoke(uuid)', 'public.get_colecao_publica(text)']
  LOOP
    IF to_regprocedure(v_rotina) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', to_regprocedure(v_rotina));
      INSERT INTO public.esteira_rpcs_protegidas (assinatura, motivo)
      VALUES (v_rotina, 'link publico retirado (20270102151000)') ON CONFLICT (assinatura) DO NOTHING;
    END IF;
  END LOOP;
END;
$rotinas$;

COMMENT ON TABLE public.quote_approval_tokens IS
  'ENCERRADA em 29/12/2026: o orcamento nao tem link publico. Fica so para leitura.';
COMMENT ON TABLE public.kit_share_tokens IS
  'ENCERRADA em 29/12/2026: o kit nao tem link publico. Fica so para leitura.';

-- 1b) a API continua atendendo pelo servidor: as rotinas acima sao chamadas pelas edge functions com service_role,
--     que enxerga o corpo das views de Compras e as rotinas de preco da variante.
GRANT SELECT ON TABLE public.v_compras_catalogo, public.v_compras_precos_faixa TO service_role;
GRANT EXECUTE ON FUNCTION public.get_product_variants_with_prices(uuid, integer) TO service_role;

-- 2) revista, colecao, favoritos e comparacao -------------------------------------------------------------------------
DROP POLICY IF EXISTS collections_anon_shared_view ON public.collections;
DROP POLICY IF EXISTS anon_read_public_collection_products ON public.collection_products;
DROP POLICY IF EXISTS fl_anon_select_via_token ON public.favorite_lists;
DROP POLICY IF EXISTS fi_anon_via_shared_list ON public.favorite_items;

DROP POLICY IF EXISTS collection_items_select ON public.collection_items;
CREATE POLICY collection_items_select ON public.collection_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.collections c
                  WHERE c.id = collection_items.collection_id AND c.user_id = (SELECT auth.uid())));

-- mesma regra da propria colecao: quem criou, ou supervisor ou acima
DROP POLICY IF EXISTS collection_products_select ON public.collection_products;
CREATE POLICY collection_products_select ON public.collection_products FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.collections c
                  WHERE c.id = collection_products.collection_id AND c.user_id = (SELECT auth.uid()))
         OR public.is_supervisor_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS users_select_own_comparisons ON public.user_comparisons;
CREATE POLICY users_select_own_comparisons ON public.user_comparisons FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 3) variantes e novidades sem login: so vitrine ----------------------------------------------------------------------
REVOKE SELECT ON TABLE public.product_variants FROM anon;
GRANT SELECT (id, product_id, sku, name, color_id, color_code, color_name, color_hex, size_id, size_code, capacity_ml,
              stock_quantity, images, selected_thumbnail, is_active, promo_code)
  ON TABLE public.product_variants TO anon;

-- a leitura por coluna vale para "quem e visitante": sem isso o GRANT acima reabriria as linhas que a regra anon
-- das colecoes e dos favoritos acabou de fechar (regra sem dono continua valendo, inclusive para visitante)
DO $sem_dono$
DECLARE
  v_p text;
BEGIN
  FOREACH v_p IN ARRAY ARRAY['collections', 'collection_products', 'favorite_items', 'favorite_lists'] LOOP
    IF to_regclass('public.' || v_p) IS NOT NULL AND EXISTS (
         SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_p AND roles::text !~ 'anon'
           AND cmd IN ('SELECT', 'ALL')) THEN
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_p);
    END IF;
  END LOOP;
END;
$sem_dono$;

REVOKE SELECT ON TABLE public.product_novelties FROM anon;
GRANT SELECT (id, product_id, detected_at, expires_at, is_active, is_highlighted, created_at, updated_at)
  ON TABLE public.product_novelties TO anon;

-- visoes de Compras e a rotina de precos da variante sao de quem entra no sistema
REVOKE SELECT ON TABLE public.v_compras_catalogo, public.v_compras_precos_faixa FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_product_variants_with_prices(uuid, integer) FROM anon;

-- 4) preparacao do catalogo -------------------------------------------------------------------------------------------
DROP POLICY IF EXISTS pad_authenticated_read ON public.produtos_padronizacao;
CREATE POLICY pad_authenticated_read ON public.produtos_padronizacao FOR SELECT TO authenticated
  USING (public.is_supervisor_or_above((SELECT auth.uid())));
DROP POLICY IF EXISTS pad_var_authenticated_read ON public.produtos_padronizacao_variantes;
CREATE POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes FOR SELECT TO authenticated
  USING (public.is_supervisor_or_above((SELECT auth.uid())));

-- tres visoes de conferencia que nenhuma tela usa
REVOKE SELECT ON TABLE public.vw_somarcas_materials, public.vw_spot_price_alerts, public.vw_xbz_produtos_sem_imagem
  FROM authenticated;

-- a verificacao periodica passa a cobrar o contrato novo
DO $trava$
DECLARE
  v_def text := replace(pg_get_functiondef('public.fn_verify_anon_catalog_grants()'::regprocedure), E'\r', '');
  v_novo text;
BEGIN
  IF position('(8) leitura por coluna' IN v_def) > 0 THEN
    RETURN;
  END IF;
  v_novo := replace(v_def, '(''public'',''collection_products''),(''public'',''collections''),', '');
  v_novo := replace(v_novo, '(''public'',''favorite_items''),(''public'',''favorite_lists''),', '');
  v_novo := replace(v_novo, '(''public'',''product_novelties''),', '');
  v_novo := replace(v_novo, '(''public'',''product_supply''),(''public'',''product_variants''),', '(''public'',''product_supply''),');
  IF v_novo = v_def OR v_novo ~ '\(''public'',''(product_variants|product_novelties|collections|favorite_lists)''\)' THEN
    RAISE EXCEPTION 'fn_verify_anon_catalog_grants mudou desde 29/12/2026: rever antes de aplicar';
  END IF;
  -- entra logo antes do fim da funcao, seja qual for a forma do corpo (END $function$, END $$, END)
  v_novo := regexp_replace(v_novo,
    '(?is)\n\s*END\s*;?\s*(\$[A-Za-z_]*\$)\s*$',
    E'\n' || '  -- (8) leitura por coluna: sem login, variantes e novidades so com as colunas de vitrine' || E'\n' ||
    '  RETURN QUERY' || E'\n' ||
    '  SELECT ''public.''||c.tab||''.''||c.col, ''column''::text, ''FORA DO CONTRATO: coluna interna com leitura sem login''::text' || E'\n' ||
    '  FROM (VALUES (''product_variants'',''supplier_sku''),(''product_variants'',''CodigoXbz''),(''product_variants'',''supplier_external_id''),' || E'\n' ||
    '               (''product_variants'',''attributes''),(''product_variants'',''sku_promo''),' || E'\n' ||
    '               (''product_novelties'',''supplier_code''),(''product_novelties'',''supplier_product_code'')) c(tab, col)' || E'\n' ||
    '  WHERE has_column_privilege(''anon'', (''public.''||c.tab)::regclass, c.col, ''SELECT'');' || E'\n' ||
    'END \1');
  IF position('(8) leitura por coluna' IN v_novo) = 0 THEN
    RAISE EXCEPTION 'fn_verify_anon_catalog_grants: o texto novo nao entrou';
  END IF;
  EXECUTE v_novo;
END;
$trava$;

RESET lock_timeout;

DO $depois$
DECLARE
  v_ruim text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v_ruim
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('get_quote_public_by_token', 'get_quote_public_portal', 'sign_quote_public', 'mark_quote_viewed',
                       'mark_quote_token_viewed', 'get_colecao_publica', 'magazine_recipient_open',
                       'magazine_recipient_progress', 'magazine_recipient_link_create')
     AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  IF v_ruim IS NOT NULL THEN
    RAISE EXCEPTION 'rotina de link ainda aberta: %', v_ruim;
  END IF;
  SELECT string_agg(a.attrelid::regclass || '.' || a.attname, ', ') INTO v_ruim
    FROM pg_attribute a
   WHERE a.attrelid IN ('public.product_variants'::regclass, 'public.product_novelties'::regclass)
     AND a.attnum > 0 AND NOT a.attisdropped AND has_column_privilege('anon', a.attrelid, a.attnum, 'SELECT')
     AND a.attname <> ALL (ARRAY['id', 'product_id', 'sku', 'name', 'color_id', 'color_code', 'color_name', 'color_hex',
       'size_id', 'size_code', 'capacity_ml', 'stock_quantity', 'images', 'selected_thumbnail', 'is_active', 'promo_code',
       'detected_at', 'expires_at', 'is_highlighted', 'created_at', 'updated_at']);
  IF v_ruim IS NOT NULL THEN
    RAISE EXCEPTION 'coluna fora da vitrine com leitura sem login: %', v_ruim;
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.product_variants', 'SELECT') THEN
    RAISE EXCEPTION 'quem entra no sistema perdeu a leitura das variantes';
  END IF;
END;
$depois$;

NOTIFY pgrst, 'reload schema';
