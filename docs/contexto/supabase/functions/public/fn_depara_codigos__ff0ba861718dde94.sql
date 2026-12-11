CREATE OR REPLACE FUNCTION public.fn_depara_codigos(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)
 RETURNS TABLE(codigo text, prioridade integer, ordem bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH m AS (
    SELECT sfm.source_field, sfm.transform_type, sfm.transform_config, COALESCE(sfm.priority, 100) AS prio
      FROM public.supplier_field_mappings sfm
     WHERE sfm.supplier_id = p_supplier_id
       AND sfm.target_field = 'categories'
  )
  -- campo texto do raw com varios codigos separados por '|' (So Marcas: matriz_de_categorias, split_pipe).
  -- E o comportamento de antes para qualquer outro transform_type.
  SELECT e.code, m.prio, e.ord
    FROM m, unnest(string_to_array(COALESCE(p_raw ->> m.source_field, ''), '|')) WITH ORDINALITY AS e(code, ord)
   WHERE COALESCE(m.transform_type, '') NOT IN ('json_object_keys', 'concat', 'direct', 'padronizacao_json_array')
  UNION ALL
  -- chaves de um objeto do raw (Asia Import: categorias)
  SELECT k.code, m.prio, k.ord
    FROM m, jsonb_object_keys(CASE WHEN jsonb_typeof(p_raw -> m.source_field) = 'object'
                                   THEN p_raw -> m.source_field ELSE '{}'::jsonb END) WITH ORDINALITY AS k(code, ord)
   WHERE m.transform_type = 'json_object_keys'
  UNION ALL
  -- campos do raw unidos por um separador; vazio se faltar algum (Spot: TypeCode_SubTypeCode)
  SELECT (SELECT CASE WHEN bool_and(NULLIF(BTRIM(p_raw ->> f.campo), '') IS NOT NULL)
                      THEN string_agg(BTRIM(p_raw ->> f.campo), COALESCE(m.transform_config ->> 'separador', '_') ORDER BY f.o) END
            FROM jsonb_array_elements_text(m.transform_config -> 'campos') WITH ORDINALITY AS f(campo, o)),
         m.prio, 1::bigint
    FROM m
   WHERE m.transform_type = 'concat'
  UNION ALL
  -- um campo do raw como esta (Spot: TypeCode)
  SELECT p_raw ->> m.source_field, m.prio, 1::bigint
    FROM m
   WHERE m.transform_type = 'direct'
  UNION ALL
  -- uma chave de cada elemento de uma lista jsonb da padronizacao (XBZ: supplier_categories[*].path)
  SELECT a.el ->> (m.transform_config ->> 'chave'), m.prio, a.ord
    FROM m, jsonb_array_elements(CASE WHEN jsonb_typeof(p_pad -> m.source_field) = 'array'
                                      THEN p_pad -> m.source_field ELSE '[]'::jsonb END) WITH ORDINALITY AS a(el, ord)
   WHERE m.transform_type = 'padronizacao_json_array';
$function$
