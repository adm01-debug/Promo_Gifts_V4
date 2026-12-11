CREATE OR REPLACE FUNCTION public.fn_remove_orphan_color_links(p_product_id uuid, p_old_color_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_count_removed INTEGER := 0;
    v_n INTEGER;
    v_has_other_variants BOOLEAN;
    v_category_id UUID;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT COALESCE(public.is_admin_or_above((SELECT auth.uid())), false) THEN
        RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior' USING ERRCODE = '42501';
    END IF;
    IF p_product_id IS NULL OR p_old_color_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'message', 'Parâmetros inválidos', 'removed', 0);
    END IF;

    FOR v_category_id IN
        SELECT cc.category_id FROM category_colors cc
        WHERE cc.color_group_id = p_old_color_id AND cc.is_active = true
    LOOP
        SELECT EXISTS(SELECT 1 FROM product_variants pv
                      WHERE pv.product_id = p_product_id AND pv.color_id = p_old_color_id)
          INTO v_has_other_variants;

        IF NOT v_has_other_variants THEN
            -- nada se apaga: o vinculo vai para o arquivo e so entao sai da PCA (a principal nunca sai)
            INSERT INTO product_category_assignments_arquivo (id, product_id, category_id, is_primary, display_order, created_at, motivo)
            SELECT a.id, a.product_id, a.category_id, a.is_primary, a.display_order, a.created_at, 'fn_remove_orphan_color_links'
              FROM product_category_assignments a
             WHERE a.product_id = p_product_id AND a.category_id = v_category_id AND a.is_primary = false;

            DELETE FROM product_category_assignments
            WHERE product_id = p_product_id
              AND category_id = v_category_id
              AND is_primary = false
              AND EXISTS (SELECT 1 FROM product_category_assignments_arquivo x WHERE x.id = product_category_assignments.id);
            GET DIAGNOSTICS v_n = ROW_COUNT;
            IF v_n > 0 THEN v_count_removed := v_count_removed + 1; END IF;
        END IF;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'product_id', p_product_id, 'old_color_id', p_old_color_id, 'removed', v_count_removed);
END;
$function$
