CREATE OR REPLACE FUNCTION public.process_spot_products(p_batch_size integer DEFAULT 100)
 RETURNS TABLE(batch_id uuid, processed_count integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_product RECORD;
    v_variant RECORD;
    v_product_id UUID;
    v_variant_id UUID;
    v_variants_count INTEGER;
    v_processed_count INTEGER := 0;
    v_batch_id UUID;
BEGIN
    -- ════════════════════════════════════════
    -- CRITICAL FIX: Setar flag de bulk import
    -- Suprime triggers não-essenciais durante processamento em massa
    -- ════════════════════════════════════════
    PERFORM set_config('app.bulk_import_mode', 'true', true); -- true = sessão local

    -- Criar batch
    INSERT INTO supplier_import_batches (
        id, supplier_id, started_at, status
    ) VALUES (
        gen_random_uuid(),
        'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::UUID,
        NOW(), 'processing'
    )
    RETURNING id INTO v_batch_id;

    -- Processar produtos
    FOR v_product IN (
        SELECT DISTINCT ON (raw_data->>'ProdReference')
            id, supplier_id, raw_data,
            raw_data->>'ProdReference' as prod_ref,
            raw_data->>'Name' as name
        FROM supplier_products_raw
        WHERE processed = false
          AND supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::UUID
        ORDER BY raw_data->>'ProdReference', imported_at DESC
        LIMIT p_batch_size
    ) LOOP
        BEGIN
            INSERT INTO products (
                organization_id, supplier_id, name, sku, supplier_reference,
                product_type, is_active, created_at, updated_at
            ) VALUES (
                '5db5aee1-064b-4ef4-9193-345dcd8274ea'::UUID,
                v_product.supplier_id,
                clean_spot_name(v_product.name),
                'SPOT-' || v_product.prod_ref,
                v_product.prod_ref,
                'product', true, NOW(), NOW()
            )
            ON CONFLICT (sku) DO UPDATE SET
                name = EXCLUDED.name,
                updated_at = NOW()
            RETURNING id INTO v_product_id;

            v_processed_count := v_processed_count + 1;

            -- Marcar como processado
            UPDATE supplier_products_raw
            SET processed = true
            WHERE id = v_product.id;

        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[process_spot_products] Erro no produto %: %', v_product.prod_ref, SQLERRM;
        END;
    END LOOP;

    -- ════════════════════════════════════════
    -- CRITICAL FIX: Desligar flag de bulk import
    -- ════════════════════════════════════════
    PERFORM set_config('app.bulk_import_mode', 'false', true);

    -- Finalizar batch
    UPDATE supplier_import_batches
    SET status = 'completed',
        completed_at = NOW(),
        products_processed = v_processed_count
    WHERE id = v_batch_id;

    RETURN QUERY SELECT v_batch_id, v_processed_count, 'SUCCESS'::TEXT;

EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('app.bulk_import_mode', 'false', true);
    RAISE;
END;
$function$
