-- Rollback: 20261208233000_depara_cobertura
-- Tira as funcoes do painel de cobertura do de-para e volta fn_depara_categoria ao texto da
-- 20261208230000 (leitura dos codigos dentro dela). Nenhum dado e tocado.
-- Efeito no front: o painel de cobertura de /admin/categoria-a-revisar mostra o estado de erro; a fila
-- continua funcionando.

DROP FUNCTION IF EXISTS public.fn_depara_cobertura(integer);
DROP FUNCTION IF EXISTS public.fn_depara_codigos_sem_mapeamento(integer, uuid);

-- texto identico ao da 20261208230000
CREATE OR REPLACE FUNCTION public.fn_depara_categoria(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH m AS (
    SELECT sfm.source_field, sfm.transform_type, sfm.transform_config, COALESCE(sfm.priority, 100) AS prio
      FROM public.supplier_field_mappings sfm
     WHERE sfm.supplier_id = p_supplier_id
       AND sfm.target_field = 'categories'
  ), codigos AS (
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
           m.prio, 1
      FROM m
     WHERE m.transform_type = 'concat'
    UNION ALL
    -- um campo do raw como esta (Spot: TypeCode)
    SELECT p_raw ->> m.source_field, m.prio, 1
      FROM m
     WHERE m.transform_type = 'direct'
    UNION ALL
    -- uma chave de cada elemento de uma lista jsonb da padronizacao (XBZ: supplier_categories[*].path)
    SELECT a.el ->> (m.transform_config ->> 'chave'), m.prio, a.ord
      FROM m, jsonb_array_elements(CASE WHEN jsonb_typeof(p_pad -> m.source_field) = 'array'
                                        THEN p_pad -> m.source_field ELSE '[]'::jsonb END) WITH ORDINALITY AS a(el, ord)
     WHERE m.transform_type = 'padronizacao_json_array'
  )
  SELECT scm.category_id
    FROM codigos e
    JOIN public.supplier_categories sc
      ON sc.supplier_id = p_supplier_id AND TRIM(sc.supplier_code) = TRIM(e.code)
     AND NOT sc.ignorar_na_categorizacao
    JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
    JOIN public.categories c ON c.id = scm.category_id AND c.is_active
   WHERE TRIM(COALESCE(e.code, '')) <> ''
   ORDER BY c.level DESC NULLS LAST, e.prio, e.ord
   LIMIT 1;
$$;

DROP FUNCTION IF EXISTS public.fn_depara_codigos(uuid, jsonb, jsonb);
