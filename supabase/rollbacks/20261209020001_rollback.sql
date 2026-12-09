-- Rollback: 20261209020001_reprocess_catalogo_guarda_cursor
-- Volta reprocess_all_automations, reprocess_all_products e reprocess_product_materials às versões do
-- baseline 20261208120000 (sem guarda, sem cursor, default de fornecedor cravado). Nenhum dado é tocado.
DROP FUNCTION IF EXISTS public.reprocess_all_automations(integer, uuid, uuid);
DROP FUNCTION IF EXISTS public.reprocess_all_products(integer, uuid, boolean, uuid);
DROP FUNCTION IF EXISTS public.reprocess_product_materials(integer, uuid, uuid);

CREATE OR REPLACE FUNCTION "public"."reprocess_all_automations"("p_batch_size" integer DEFAULT 100, "p_supplier_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("processed" integer, "tags_linked" integer, "properties_linked" integer, "eco_marked" integer, "feminine_marked" integer, "dates_linked" integer)
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_product RECORD;
    v_processed INTEGER := 0;
    v_tags INTEGER := 0;
    v_properties INTEGER := 0;
    v_eco INTEGER := 0;
    v_feminine INTEGER := 0;
    v_dates INTEGER := 0;
    v_temp INTEGER;
    v_temp_bool BOOLEAN;
BEGIN
    -- Loop pelos produtos
    FOR v_product IN (
        SELECT p.id, p.supplier_id
        FROM products p
        WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
        ORDER BY p.created_at DESC
        LIMIT p_batch_size
    )
    LOOP
        -- Tags
        v_temp := fn_auto_link_tags(v_product.id, v_product.supplier_id);
        v_tags := v_tags + v_temp;
        
        -- Properties
        v_temp := fn_auto_link_properties(v_product.id, v_product.supplier_id);
        v_properties := v_properties + v_temp;
        
        -- ECO
        v_temp_bool := fn_auto_link_eco(v_product.id);
        IF v_temp_bool THEN v_eco := v_eco + 1; END IF;
        
        -- Feminino
        v_temp_bool := fn_auto_link_feminino(v_product.id);
        IF v_temp_bool THEN v_feminine := v_feminine + 1; END IF;
        
        -- Datas
        v_temp := fn_auto_link_commemorative_dates(v_product.id);
        v_dates := v_dates + v_temp;
        
        v_processed := v_processed + 1;
    END LOOP;
    
    processed := v_processed;
    tags_linked := v_tags;
    properties_linked := v_properties;
    eco_marked := v_eco;
    feminine_marked := v_feminine;
    dates_linked := v_dates;
    
    RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."reprocess_all_products"("p_batch_size" integer DEFAULT 100, "p_supplier_id" "uuid" DEFAULT NULL::"uuid", "p_force_reclassify" boolean DEFAULT false) RETURNS TABLE("processed" integer, "classified" integer, "materials_linked" integer, "prices_calculated" integer, "errors" integer)
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_product RECORD;
    v_result JSONB;
    v_materials INTEGER;
    v_price NUMERIC;
    v_processed INTEGER := 0;
    v_classified INTEGER := 0;
    v_materials_total INTEGER := 0;
    v_prices_total INTEGER := 0;
    v_errors INTEGER := 0;
BEGIN
    FOR v_product IN (
        SELECT p.id, p.name, p.category_id, p.supplier_id
        FROM products p
        WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
          AND (p_force_reclassify OR p.category_id IS NULL)
        ORDER BY p.created_at DESC
        LIMIT p_batch_size
    )
    LOOP
        BEGIN
            -- 1. Classificar (CORRIGIDO: ordem (name, id) + GRAVA o category_id)
            IF v_product.category_id IS NULL OR p_force_reclassify THEN
                v_result := fn_master_classify_product(v_product.name, v_product.id);
                IF v_result->>'category_id' IS NOT NULL THEN
                    UPDATE products
                       SET category_id = (v_result->>'category_id')::uuid
                     WHERE id = v_product.id;
                    v_classified := v_classified + 1;
                END IF;
            END IF;

            -- 2. Vincular materiais (path de derivação do batch)
            v_materials := fn_link_product_materials(v_product.id, v_product.supplier_id);
            v_materials_total := v_materials_total + v_materials;

            -- 3. Calcular preço
            v_price := fn_calculate_sale_price(v_product.id);
            IF v_price IS NOT NULL THEN
                v_prices_total := v_prices_total + 1;
            END IF;

            v_processed := v_processed + 1;

        EXCEPTION WHEN OTHERS THEN
            v_errors := v_errors + 1;
            RAISE NOTICE 'Erro processando %: %', v_product.id, SQLERRM;
        END;
    END LOOP;

    processed := v_processed;
    classified := v_classified;
    materials_linked := v_materials_total;
    prices_calculated := v_prices_total;
    errors := v_errors;

    RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."reprocess_product_materials"("p_batch_size" integer DEFAULT 100, "p_supplier_id" "uuid" DEFAULT 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::"uuid") RETURNS TABLE("processed" integer, "materials_linked" integer, "products_with_materials" integer)
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_product RECORD;
    v_materials INTEGER;
    v_processed INTEGER := 0;
    v_linked INTEGER := 0;
BEGIN
    -- Loop pelos produtos que ainda não têm materiais
    FOR v_product IN (
        SELECT p.id, p.supplier_id
        FROM products p
        LEFT JOIN product_materials pm ON pm.product_id = p.id
        WHERE p.supplier_id = p_supplier_id
          AND pm.id IS NULL  -- Apenas produtos SEM materiais
        ORDER BY p.created_at DESC
        LIMIT p_batch_size
    )
    LOOP
        v_materials := fn_link_product_materials(v_product.id, v_product.supplier_id);
        v_linked := v_linked + v_materials;
        v_processed := v_processed + 1;
    END LOOP;
    
    -- Contar produtos com materiais
    SELECT COUNT(DISTINCT product_id)
    INTO products_with_materials
    FROM product_materials;
    
    processed := v_processed;
    materials_linked := v_linked;
    
    RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.reprocess_all_automations(integer, uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reprocess_all_automations(integer, uuid) TO authenticated;
GRANT ALL ON FUNCTION public.reprocess_all_automations(integer, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.reprocess_all_products(integer, uuid, boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reprocess_all_products(integer, uuid, boolean) TO authenticated;
GRANT ALL ON FUNCTION public.reprocess_all_products(integer, uuid, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.reprocess_product_materials(integer, uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reprocess_product_materials(integer, uuid) TO authenticated;
GRANT ALL ON FUNCTION public.reprocess_product_materials(integer, uuid) TO service_role;
