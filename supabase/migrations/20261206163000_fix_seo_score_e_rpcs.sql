-- 20261206163000_fix_seo_score_e_rpcs.sql
--
-- PROBLEMA 1 — a nota de SEO do catálogo está congelada desde 16/07/2026.
--   public.calculate_seo_score lê archive.product_specifications, que NÃO existe
--   (42P01: relation "archive.product_specifications" does not exist).
--   public.fn_update_all_seo_scores chama essa função dentro de um
--   "EXCEPTION WHEN OTHERS THEN v_errors := v_errors + 1", ou seja: engole o erro
--   produto por produto, não atualiza nada e ainda devolve success=false sem
--   quebrar o cron. O cron job 95 (fn_update_all_seo_scores) tem 15/15 execuções
--   marcadas 'succeeded', enquanto max(products.seo_last_audit_at) e
--   max(seo_audit_log.audited_at) estão parados em 2026-07-16 05:30.
--   Correção: a tabela viva de especificações é public.product_properties
--   (não tem coluna is_active). Esta migration troca SOMENTE esse bloco; todo o
--   resto da função é idêntico ao que está em produção hoje.
--   Efeito medido sobre os 8.047 produtos ativos: 2.979 ganham +5, 3.993 ganham
--   +3 e 1.075 continuam iguais (sem especificação cadastrada).
--
-- PROBLEMA 2 — o estado de SEO não aparece em tela nenhuma.
--   public.vw_seo_dashboard e public.vw_products_seo_status existem, são
--   security_invoker=true e não têm GRANT SELECT para authenticated, portanto o
--   front não consegue ler (42501: permission denied for view). GRANT SELECT
--   direto não resolve: as views dependem de objetos que authenticated não
--   alcança. Expostas aqui por RPC SECURITY DEFINER com trava de papel
--   (is_admin_or_above = supervisor ou acima) dentro da função.

-- 1) correção do cálculo ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_seo_score(p_product_id uuid)
 RETURNS TABLE(score integer, issues jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product     RECORD;
  v_score       INTEGER := 0;
  v_issues      JSONB   := '[]'::jsonb;
  v_image_count INTEGER;
  v_faq_count   INTEGER;
  v_spec_count  INTEGER;
  v_alt_count   INTEGER;
BEGIN
  SELECT * INTO v_product FROM products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 0, '["Produto não encontrado"]'::jsonb;
    RETURN;
  END IF;

  IF v_product.name IS NOT NULL AND LENGTH(TRIM(v_product.name)) >= 10 THEN
    v_score := v_score + 10;
  ELSE
    v_issues := v_issues || '["Nome muito curto (mínimo 10 caracteres)"]'::jsonb;
  END IF;
  IF v_product.slug IS NOT NULL AND LENGTH(TRIM(v_product.slug)) >= 5 THEN
    v_score := v_score + 10;
  ELSE
    v_issues := v_issues || '["Slug não definido ou muito curto"]'::jsonb;
  END IF;
  IF v_product.meta_title IS NOT NULL AND LENGTH(TRIM(v_product.meta_title)) > 0 THEN
    v_score := v_score + 10;
    IF LENGTH(v_product.meta_title) BETWEEN 30 AND 70 THEN
      v_score := v_score + 5;
    ELSE
      v_issues := v_issues || '["Meta title fora do tamanho ideal (30-70 chars)"]'::jsonb;
    END IF;
  ELSE
    v_issues := v_issues || '["Meta title não definido"]'::jsonb;
  END IF;
  IF v_product.meta_description IS NOT NULL AND LENGTH(TRIM(v_product.meta_description)) > 0 THEN
    v_score := v_score + 10;
    IF LENGTH(v_product.meta_description) BETWEEN 100 AND 170 THEN
      v_score := v_score + 5;
    ELSE
      v_issues := v_issues || '["Meta description fora do tamanho ideal (100-170 chars)"]'::jsonb;
    END IF;
  ELSE
    v_issues := v_issues || '["Meta description não definida"]'::jsonb;
  END IF;
  IF v_product.description IS NOT NULL AND LENGTH(TRIM(v_product.description)) > 0 THEN
    IF LENGTH(v_product.description) >= 300 THEN
      v_score := v_score + 15;
    ELSIF LENGTH(v_product.description) >= 100 THEN
      v_score := v_score + 10;
      v_issues := v_issues || '["Descrição poderia ser mais detalhada (ideal 300+ chars)"]'::jsonb;
    ELSE
      v_score := v_score + 5;
      v_issues := v_issues || '["Descrição muito curta (ideal 300+ chars)"]'::jsonb;
    END IF;
  ELSE
    v_issues := v_issues || '["Descrição não definida"]'::jsonb;
  END IF;
  IF v_product.short_description IS NOT NULL AND LENGTH(TRIM(v_product.short_description)) >= 30 THEN
    v_score := v_score + 5;
  ELSE
    v_issues := v_issues || '["Descrição curta não definida ou muito breve (ideal 30+ chars)"]'::jsonb;
  END IF;
  IF v_product.ai_summary IS NOT NULL AND LENGTH(TRIM(v_product.ai_summary)) >= 100 THEN
    v_score := v_score + 5;
  END IF;

  SELECT COUNT(*) INTO v_image_count FROM product_images WHERE product_id = p_product_id AND is_active = true;
  IF v_image_count >= 5 THEN v_score := v_score + 15;
  ELSIF v_image_count >= 3 THEN v_score := v_score + 10; v_issues := v_issues || '["Adicionar mais imagens (ideal 5+)"]'::jsonb;
  ELSIF v_image_count >= 1 THEN v_score := v_score + 5; v_issues := v_issues || '["Poucas imagens (ideal 5+)"]'::jsonb;
  ELSE v_issues := v_issues || '["Sem imagens cadastradas"]'::jsonb;
  END IF;

  IF v_image_count > 0 THEN
    SELECT COUNT(*) INTO v_alt_count FROM product_images WHERE product_id = p_product_id AND is_active = true AND alt_text IS NOT NULL;
    IF v_alt_count = v_image_count THEN v_score := v_score + 3; END IF;
  END IF;

  SELECT COUNT(*) INTO v_faq_count FROM product_faqs WHERE product_id = p_product_id AND is_active = true;
  IF v_faq_count >= 3 THEN v_score := v_score + 5;
  ELSIF v_faq_count >= 1 THEN v_score := v_score + 3;
  END IF;

  -- FIX 20261206: era archive.product_specifications (inexistente -> 42P01 em todo
  -- produto, engolido pelo EXCEPTION de fn_update_all_seo_scores). A tabela viva de
  -- especificações é public.product_properties e não tem coluna is_active.
  SELECT COUNT(*) INTO v_spec_count FROM product_properties WHERE product_id = p_product_id;
  IF v_spec_count >= 5 THEN v_score := v_score + 5;
  ELSIF v_spec_count >= 1 THEN v_score := v_score + 3;
  END IF;

  IF v_product.schema_json IS NOT NULL THEN v_score := v_score + 2; END IF;

  v_score := LEAST(GREATEST(v_score, 0), 100);
  RETURN QUERY SELECT v_score, v_issues;
END;
$function$;

-- 2) leitura do painel -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_seo_dashboard()
 RETURNS TABLE(
   entidade text, total bigint,
   pct_com_slug numeric, pct_com_meta_title numeric, pct_com_meta_description numeric,
   pct_com_ai_title numeric, pct_com_ai_summary numeric, pct_com_schema_json numeric,
   score_medio numeric, distribuicao_scores text
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.entidade, v.total,
           v.pct_com_slug, v.pct_com_meta_title, v.pct_com_meta_description,
           v.pct_com_ai_title, v.pct_com_ai_summary, v.pct_com_schema_json,
           v.score_medio, v.distribuicao_scores
      FROM public.vw_seo_dashboard v;
END;
$function$;

COMMENT ON FUNCTION public.fn_seo_dashboard() IS
  'Expoe public.vw_seo_dashboard ao front (a view e security_invoker e authenticated nao consegue ler). Trava de papel: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_seo_dashboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_seo_dashboard() TO authenticated;

-- 3) lista de produtos por estado de SEO -------------------------------------
-- p_status usa codigo ASCII (otimo|bom|regular|ruim) derivado do proprio rotulo
-- da view, que e a fonte da verdade da faixa de score — o front nao repete nem
-- o emoji nem os limites de pontuacao.
CREATE OR REPLACE FUNCTION public.fn_seo_products_status(
  p_status text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_limit  integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
 RETURNS TABLE(
   id uuid, name text, sku text, slug text, supplier_name text,
   seo_score integer, seo_status text, seo_status_code text,
   has_meta_title text, has_meta_description text, has_good_description text,
   has_schema_json text,
   meta_title_length integer, meta_description_length integer, description_length integer,
   image_count bigint, images_with_alt bigint,
   seo_last_audit_at timestamptz, total_count bigint
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_status text    := NULLIF(TRIM(LOWER(COALESCE(p_status, ''))), '');
  v_search text    := NULLIF(TRIM(COALESCE(p_search, '')), '');
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    WITH base AS (
      SELECT v.*,
             CASE
               WHEN v.seo_status ILIKE '%timo%'   THEN 'otimo'
               WHEN v.seo_status ILIKE '%bom%'     THEN 'bom'
               WHEN v.seo_status ILIKE '%regular%' THEN 'regular'
               WHEN v.seo_status ILIKE '%ruim%'    THEN 'ruim'
               ELSE 'outro'
             END AS status_code
        FROM public.vw_products_seo_status v
    )
    SELECT b.id, b.name, b.sku, b.slug, b.supplier_name,
           b.seo_score, b.seo_status, b.status_code,
           b.has_meta_title, b.has_meta_description, b.has_good_description,
           b.has_schema_json,
           b.meta_title_length, b.meta_description_length, b.description_length,
           b.image_count, b.images_with_alt,
           b.seo_last_audit_at,
           COUNT(*) OVER () AS total_count
      FROM base b
     WHERE (v_status IS NULL OR b.status_code = v_status)
       AND (
         v_search IS NULL
         OR b.name ILIKE '%' || v_search || '%'
         OR b.sku  ILIKE '%' || v_search || '%'
       )
     ORDER BY b.seo_score ASC, b.id ASC
     LIMIT v_limit OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

COMMENT ON FUNCTION public.fn_seo_products_status(text, text, integer, integer) IS
  'Expoe public.vw_products_seo_status ao front, pior score primeiro. Trava de papel: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_seo_products_status(text, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_seo_products_status(text, text, integer, integer) TO authenticated;

-- 4) recalculo sob demanda de um produto -------------------------------------
CREATE OR REPLACE FUNCTION public.fn_seo_recalc_product(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_prev   INTEGER;
  v_slug   TEXT;
  v_mtitle TEXT;
  v_score  INTEGER;
  v_issues JSONB;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(seo_score, 0), slug, meta_title
    INTO v_prev, v_slug, v_mtitle
    FROM public.products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'produto não encontrado');
  END IF;

  SELECT s.score, s.issues INTO v_score, v_issues
    FROM public.calculate_seo_score(p_product_id) s;

  UPDATE public.products
     SET seo_score = v_score, seo_issues = v_issues, seo_last_audit_at = now()
   WHERE id = p_product_id;

  -- mesma gravacao de historico de fn_update_all_seo_scores; aqui o gatilho e 'manual'
  INSERT INTO public.seo_audit_log (
    id, entity_type, entity_id, seo_score, previous_score,
    issues, warnings, passed_checks, suggestions, meta_snapshot, audited_at, audit_trigger
  ) VALUES (
    gen_random_uuid(), 'product', p_product_id, v_score, v_prev,
    COALESCE(v_issues, '[]'::jsonb), '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    jsonb_build_object('slug', v_slug, 'meta_title', v_mtitle, 'scored_at', now()),
    now(), 'manual'
  );

  RETURN jsonb_build_object('success', true, 'seo_score', v_score,
                            'previous_score', v_prev, 'issues', COALESCE(v_issues, '[]'::jsonb));
END;
$function$;

COMMENT ON FUNCTION public.fn_seo_recalc_product(uuid) IS
  'Recalcula a nota de SEO de um produto e registra em seo_audit_log (audit_trigger=manual). Trava de papel: is_admin_or_above.';
REVOKE ALL ON FUNCTION public.fn_seo_recalc_product(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_seo_recalc_product(uuid) TO authenticated;

-- anon nao executa as RPCs novas ---------------------------------------------
-- O schema public tem default ACL de supabase_admin com `anon=X` para funcao
-- nova (pg_default_acl), e `REVOKE ... FROM PUBLIC` NAO remove grant nominal
-- de role — foi exatamente o P1 da 20261204150000, corrigido pela
-- 20261205013000 e apontado pelo gate scripts/check-secdef-anon-drift.mjs.
-- Nao se aplica a calculate_seo_score: ela ja existia e CREATE OR REPLACE
-- preserva o ACL dela.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_seo_dashboard() FROM anon;
    REVOKE ALL ON FUNCTION public.fn_seo_products_status(text, text, integer, integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_seo_recalc_product(uuid) FROM anon;
  END IF;
END$$;
