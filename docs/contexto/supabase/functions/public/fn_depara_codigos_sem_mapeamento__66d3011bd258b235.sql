CREATE OR REPLACE FUNCTION public.fn_depara_codigos_sem_mapeamento(p_dias integer DEFAULT 30, p_fornecedor uuid DEFAULT NULL::uuid)
 RETURNS TABLE(fornecedor_id uuid, fornecedor text, codigo text, nome_codigo text, motivo text, produtos bigint)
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
  WITH carga AS (
    SELECT pp.id, pp.supplier_id, spr.raw_data, to_jsonb(pp) AS pad
      FROM produtos_padronizacao pp
      LEFT JOIN supplier_products_raw spr ON spr.id = pp.raw_id
     WHERE (pp.updated_at >= v_desde OR spr.updated_at >= v_desde)
       AND (p_fornecedor IS NULL OR pp.supplier_id = p_fornecedor)
       AND EXISTS (SELECT 1 FROM supplier_field_mappings sfm
                    WHERE sfm.supplier_id = pp.supplier_id AND sfm.target_field = 'categories')
  ), vistos AS (
    SELECT DISTINCT carga.supplier_id, TRIM(e.codigo) AS codigo, carga.id
      FROM carga, public.fn_depara_codigos(carga.supplier_id, carga.raw_data, carga.pad) e
     WHERE TRIM(COALESCE(e.codigo, '')) <> ''
  ), sem AS (
    SELECT v.supplier_id,
           v.codigo,
           max(sc.supplier_name) AS nome_codigo,
           CASE WHEN max(sc.id::text) IS NULL THEN 'sem_cadastro' ELSE 'sem_destino' END AS motivo,
           count(DISTINCT v.id) AS produtos
      FROM vistos v
      LEFT JOIN supplier_categories sc
        ON sc.supplier_id = v.supplier_id AND TRIM(sc.supplier_code) = v.codigo
     WHERE sc.id IS NULL
        OR (NOT sc.ignorar_na_categorizacao
            AND NOT EXISTS (SELECT 1
                              FROM supplier_category_mappings scm
                              JOIN categories c ON c.id = scm.category_id AND c.is_active
                             WHERE scm.supplier_category_id = sc.id))
     GROUP BY v.supplier_id, v.codigo
  )
  SELECT sem.supplier_id,
         s.name::text,
         sem.codigo,
         sem.nome_codigo::text,
         sem.motivo,
         sem.produtos
    FROM sem
    LEFT JOIN suppliers s ON s.id = sem.supplier_id
   ORDER BY sem.produtos DESC, s.name, sem.codigo;
END;
$function$
