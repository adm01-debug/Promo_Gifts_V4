CREATE OR REPLACE FUNCTION public.fn_depara_cobertura(p_dias integer DEFAULT 30)
 RETURNS TABLE(fornecedor_id uuid, fornecedor text, novos bigint, novos_subcategoria_final bigint, novos_categoria_mae bigint, novos_sem_categoria bigint, ativos_categoria_mae bigint, codigos_sem_mapeamento bigint, produtos_com_codigo_sem_mapeamento bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_desde timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(p_dias, 30), 1), 365));
BEGIN
  IF NOT COALESCE(public.is_admin_or_above(auth.uid()), false) THEN
    RAISE EXCEPTION 'Acesso negado: só administradores veem a cobertura do de-para de categoria.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH filhas AS (
    SELECT c.parent_id, count(*) AS qtd
      FROM categories c
     WHERE c.is_active AND c.parent_id IS NOT NULL
     GROUP BY c.parent_id
  ),
  prod AS (
    SELECT p.supplier_id,
           p.is_active,
           p.created_at >= v_desde AS novo,
           CASE
             WHEN f.qtd IS NOT NULL THEN 'mae'
             WHEN cat.id IS NOT NULL AND cat.is_active
                  AND cat.id <> 'c0000000-0000-0000-0000-000000000000'::uuid THEN 'final'
             ELSE 'sem'
           END AS situacao
      FROM products p
      LEFT JOIN categories cat ON cat.id = p.category_id
      LEFT JOIN filhas f       ON f.parent_id = p.category_id
     WHERE p.deleted_at IS NULL
       AND p.supplier_id IS NOT NULL
  ),
  resumo AS (
    SELECT prod.supplier_id,
           count(*) FILTER (WHERE novo)                                  AS novos,
           count(*) FILTER (WHERE novo AND situacao = 'final')           AS novos_final,
           count(*) FILTER (WHERE novo AND situacao = 'mae')             AS novos_mae,
           count(*) FILTER (WHERE novo AND situacao = 'sem')             AS novos_sem,
           count(*) FILTER (WHERE prod.is_active AND situacao = 'mae')   AS ativos_mae
      FROM prod
     GROUP BY prod.supplier_id
  ),
  codigos AS (
    SELECT x.fornecedor_id AS supplier_id, count(*) AS qtd, sum(x.produtos) AS produtos
      FROM public.fn_depara_codigos_sem_mapeamento(p_dias, NULL) x
     GROUP BY x.fornecedor_id
  )
  SELECT s.id,
         s.name::text,
         COALESCE(r.novos, 0),
         COALESCE(r.novos_final, 0),
         COALESCE(r.novos_mae, 0),
         COALESCE(r.novos_sem, 0),
         COALESCE(r.ativos_mae, 0),
         COALESCE(k.qtd, 0),
         COALESCE(k.produtos, 0)::bigint
    FROM suppliers s
    LEFT JOIN resumo r  ON r.supplier_id = s.id
    LEFT JOIN codigos k ON k.supplier_id = s.id
   WHERE COALESCE(r.novos, 0) > 0 OR COALESCE(r.ativos_mae, 0) > 0 OR COALESCE(k.qtd, 0) > 0
   ORDER BY s.name, s.id;
END;
$function$
