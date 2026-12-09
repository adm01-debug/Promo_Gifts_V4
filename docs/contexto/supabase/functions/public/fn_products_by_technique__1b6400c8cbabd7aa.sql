CREATE OR REPLACE FUNCTION public.fn_products_by_technique(p_tecnicas text[])
 RETURNS TABLE(product_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH entrada AS (
    SELECT DISTINCT lower(btrim(x)) AS v
      FROM unnest(COALESCE(p_tecnicas, '{}'::text[])) AS x
     WHERE NULLIF(btrim(x), '') IS NOT NULL
  ),
  codigos AS (
    -- id ou code de personalization_techniques → código pela ponte
    SELECT m.tecnica_gravacao_codigo::text AS codigo
      FROM personalization_technique_mappings m
      JOIN personalization_techniques pt ON pt.id = m.personalization_tech_id
     WHERE pt.id::text IN (SELECT v FROM entrada)
        OR lower(pt.code) IN (SELECT v FROM entrada)
    UNION
    -- código direto de tecnicas_gravacao
    SELECT tg.codigo::text
      FROM tecnicas_gravacao tg
     WHERE lower(tg.codigo) IN (SELECT v FROM entrada)
  )
  SELECT DISTINCT pat.product_id
    FROM print_area_techniques pat
    JOIN tabela_preco_gravacao_oficial t
      ON t.id = pat.tabela_preco_id
     AND t.ativo = true
    JOIN products p
      ON p.id = pat.product_id
     AND p.is_active = true
     AND p.deleted_at IS NULL
     AND p.is_deleted IS NOT TRUE
   WHERE pat.is_active = true
     AND t.grupo_tecnica::text IN (SELECT codigo FROM codigos)
     AND ((SELECT auth.uid()) IS NOT NULL OR (SELECT auth.role()) = 'service_role');
$function$
