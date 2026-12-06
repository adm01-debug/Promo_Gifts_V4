CREATE OR REPLACE FUNCTION public.fn_kit_material_reconcile(p_apply boolean DEFAULT false, p_excluir_textos text[] DEFAULT NULL::text[])
 RETURNS TABLE(kit_component_id uuid, tipo text, texto text, antes text, depois text, antes_secundario text, depois_secundario text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _kit_mat_rec ON COMMIT DROP AS
  SELECT c.id, c.component_type_code::text AS tipo, c.material::text AS texto,
         c.material_type_id AS antes_id,
         CASE WHEN r.secondary_material_type_id = c.material_type_id THEN c.material_type_id
              ELSE r.material_type_id END AS depois_id,
         c.secondary_material_type_id AS antes2_id,
         CASE WHEN r.secondary_material_type_id = c.material_type_id THEN r.material_type_id
              ELSE COALESCE(r.secondary_material_type_id, c.secondary_material_type_id) END AS depois2_id
    FROM product_kit_components c
    JOIN products p ON p.id = c.kit_product_id
    LEFT JOIN kit_component_types k ON k.code = c.component_type_code
    CROSS JOIN LATERAL fn_kit_material_resolve(c.material, p.supplier_id) r
   WHERE NOT c.is_packaging
     AND COALESCE(trim(c.material), '') <> ''
     -- textos cuja traducao ainda depende de entrada nova no dicionario
     AND NOT (lower(trim(c.material)) = ANY (SELECT lower(trim(t)) FROM unnest(COALESCE(p_excluir_textos, '{}'::text[])) t))
     AND r.material_type_id IS NOT NULL
     -- so pecas que ainda estao com o padrao do tipo (ou sem material)
     AND (c.material_type_id IS NULL OR c.material_type_id = k.default_material_type_id)
     AND ((CASE WHEN r.secondary_material_type_id = c.material_type_id THEN c.material_type_id
                ELSE r.material_type_id END) IS DISTINCT FROM c.material_type_id
          OR (CASE WHEN r.secondary_material_type_id = c.material_type_id THEN r.material_type_id
                ELSE COALESCE(r.secondary_material_type_id, c.secondary_material_type_id) END)
             IS DISTINCT FROM c.secondary_material_type_id)
     -- dicionario generico nao rebaixa material especifico do mesmo grupo
     AND NOT EXISTS (
       SELECT 1 FROM material_types novo JOIN material_types atual ON atual.id = c.material_type_id
        WHERE novo.id = r.material_type_id AND novo.slug LIKE '%generico%'
          AND novo.group_id = atual.group_id AND r.secondary_material_type_id IS NULL);

  IF p_apply THEN
    UPDATE product_kit_components c
       SET material_type_id = x.depois_id, secondary_material_type_id = x.depois2_id,
           updated_at = now()
      FROM _kit_mat_rec x WHERE c.id = x.id;
    UPDATE kit_component_padronizacao s
       SET material_type_id = x.depois_id, secondary_material_type_id = x.depois2_id, updated_at = now()
      FROM _kit_mat_rec x WHERE s.kit_component_id = x.id;
  END IF;

  RETURN QUERY
  SELECT x.id, x.tipo, x.texto, a.name::text, d.name::text, a2.name::text, d2.name::text
    FROM _kit_mat_rec x
    LEFT JOIN material_types a ON a.id = x.antes_id
    LEFT JOIN material_types d ON d.id = x.depois_id
    LEFT JOIN material_types a2 ON a2.id = x.antes2_id
    LEFT JOIN material_types d2 ON d2.id = x.depois2_id
   ORDER BY x.tipo, x.texto;
  DROP TABLE IF EXISTS _kit_mat_rec;
END;
$function$
