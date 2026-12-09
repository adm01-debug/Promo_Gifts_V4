-- Migration: 20261209210100_reprocess_catalogo_guarda_cursor
-- Liga ao painel "Reprocessar catálogo" (/admin/infra-ops) as 3 funções de backfill do catálogo que
-- ninguém chamava: reprocess_all_automations, reprocess_all_products e reprocess_product_materials.
--
-- Rollback: supabase/rollbacks/20261209210100_rollback.sql
-- (recria as 3 versões anteriores, iguais ao baseline 20261208120000; nenhum dado é tocado.)
--
-- Defeitos das versões anteriores (baseline 20261208120000, linhas 70370-70550):
--   a) Sem guarda de papel: qualquer `authenticated` podia rodar o backfill. Agora exige
--      is_admin_or_above(auth.uid()) (42501), como a policy de escrita do catálogo.
--   b) Sem teto de lote: p_batch_size ilimitado. Agora LEAST(GREATEST(p,1), 500).
--   c) Sem paginação: `ORDER BY created_at DESC LIMIT p_batch_size` devolvia sempre os mesmos
--      produtos mais novos (e, em reprocess_all_products/materials, os que a função não consegue
--      resolver continuam elegíveis), então um laço "próximo lote" nunca andava. Entra o parâmetro
--      `p_after_id` (keyset por id, sem empate) e a coluna `next_cursor` no retorno (NULL = fim).
--   d) reprocess_product_materials trazia o fornecedor cravado `bcfc0d02-...` como default
--      (resto de um backfill pontual). Agora o default é NULL = todos os fornecedores.
--
-- As assinaturas mudam (parâmetro novo e coluna nova no retorno): DROP das antigas + CREATE.
-- Continuam SECURITY INVOKER: a RLS de products/product_tags/product_materials vale para quem chama.
-- EXECUTE só para authenticated e service_role (como antes); anon e PUBLIC sem acesso.

DROP FUNCTION IF EXISTS public.reprocess_all_automations(integer, uuid);
DROP FUNCTION IF EXISTS public.reprocess_all_products(integer, uuid, boolean);
DROP FUNCTION IF EXISTS public.reprocess_product_materials(integer, uuid);

CREATE OR REPLACE FUNCTION public.reprocess_all_automations(
  p_batch_size integer DEFAULT 100,
  p_supplier_id uuid DEFAULT NULL,
  p_after_id uuid DEFAULT NULL
) RETURNS TABLE(
  processed integer,
  tags_linked integer,
  properties_linked integer,
  eco_marked integer,
  feminine_marked integer,
  dates_linked integer,
  next_cursor uuid
)
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_product RECORD;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_batch_size, 100), 1), 500);
  v_processed INTEGER := 0;
  v_tags INTEGER := 0;
  v_properties INTEGER := 0;
  v_eco INTEGER := 0;
  v_feminine INTEGER := 0;
  v_dates INTEGER := 0;
  v_temp INTEGER;
  v_temp_bool BOOLEAN;
  v_last_id UUID;
BEGIN
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden: requires admin role' USING ERRCODE = '42501';
  END IF;

  FOR v_product IN (
    SELECT p.id, p.supplier_id
    FROM products p
    WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
      AND (p_after_id IS NULL OR p.id > p_after_id)
    ORDER BY p.id
    LIMIT v_limit
  )
  LOOP
    v_last_id := v_product.id;

    v_temp := fn_auto_link_tags(v_product.id, v_product.supplier_id);
    v_tags := v_tags + v_temp;

    v_temp := fn_auto_link_properties(v_product.id, v_product.supplier_id);
    v_properties := v_properties + v_temp;

    v_temp_bool := fn_auto_link_eco(v_product.id);
    IF v_temp_bool THEN v_eco := v_eco + 1; END IF;

    v_temp_bool := fn_auto_link_feminino(v_product.id);
    IF v_temp_bool THEN v_feminine := v_feminine + 1; END IF;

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
  next_cursor := CASE WHEN v_processed >= v_limit THEN v_last_id ELSE NULL END;

  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.reprocess_all_products(
  p_batch_size integer DEFAULT 100,
  p_supplier_id uuid DEFAULT NULL,
  p_force_reclassify boolean DEFAULT false,
  p_after_id uuid DEFAULT NULL
) RETURNS TABLE(
  processed integer,
  classified integer,
  materials_linked integer,
  prices_calculated integer,
  errors integer,
  next_cursor uuid
)
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_product RECORD;
  v_result JSONB;
  v_materials INTEGER;
  v_price NUMERIC;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_batch_size, 100), 1), 500);
  v_processed INTEGER := 0;
  v_seen INTEGER := 0;
  v_classified INTEGER := 0;
  v_materials_total INTEGER := 0;
  v_prices_total INTEGER := 0;
  v_errors INTEGER := 0;
  v_last_id UUID;
BEGIN
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden: requires admin role' USING ERRCODE = '42501';
  END IF;

  FOR v_product IN (
    SELECT p.id, p.name, p.category_id, p.supplier_id
    FROM products p
    WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
      AND (p_force_reclassify OR p.category_id IS NULL)
      AND (p_after_id IS NULL OR p.id > p_after_id)
    ORDER BY p.id
    LIMIT v_limit
  )
  LOOP
    v_seen := v_seen + 1;
    v_last_id := v_product.id;
    BEGIN
      -- 1. Classificar (ordem (name, id); grava o category_id)
      IF v_product.category_id IS NULL OR p_force_reclassify THEN
        v_result := fn_master_classify_product(v_product.name, v_product.id);
        IF v_result->>'category_id' IS NOT NULL THEN
          UPDATE products
             SET category_id = (v_result->>'category_id')::uuid
           WHERE id = v_product.id;
          v_classified := v_classified + 1;
        END IF;
      END IF;

      -- 2. Vincular materiais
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
  -- Conta os produtos vistos (inclusive os com erro) para decidir se a fila acabou.
  next_cursor := CASE WHEN v_seen >= v_limit THEN v_last_id ELSE NULL END;

  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.reprocess_product_materials(
  p_batch_size integer DEFAULT 100,
  p_supplier_id uuid DEFAULT NULL,
  p_after_id uuid DEFAULT NULL
) RETURNS TABLE(
  processed integer,
  materials_linked integer,
  products_with_materials integer,
  next_cursor uuid
)
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_product RECORD;
  v_materials INTEGER;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_batch_size, 100), 1), 500);
  v_processed INTEGER := 0;
  v_linked INTEGER := 0;
  v_last_id UUID;
BEGIN
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden: requires admin role' USING ERRCODE = '42501';
  END IF;

  -- Produtos que ainda não têm nenhum material
  FOR v_product IN (
    SELECT p.id, p.supplier_id
    FROM products p
    WHERE (p_supplier_id IS NULL OR p.supplier_id = p_supplier_id)
      AND (p_after_id IS NULL OR p.id > p_after_id)
      AND NOT EXISTS (SELECT 1 FROM product_materials pm WHERE pm.product_id = p.id)
    ORDER BY p.id
    LIMIT v_limit
  )
  LOOP
    v_last_id := v_product.id;
    v_materials := fn_link_product_materials(v_product.id, v_product.supplier_id);
    v_linked := v_linked + v_materials;
    v_processed := v_processed + 1;
  END LOOP;

  SELECT COUNT(DISTINCT pm.product_id)
  INTO products_with_materials
  FROM product_materials pm;

  processed := v_processed;
  materials_linked := v_linked;
  next_cursor := CASE WHEN v_processed >= v_limit THEN v_last_id ELSE NULL END;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.reprocess_all_automations(integer, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reprocess_all_automations(integer, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.reprocess_all_automations(integer, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reprocess_all_automations(integer, uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.reprocess_all_products(integer, uuid, boolean, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reprocess_all_products(integer, uuid, boolean, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.reprocess_all_products(integer, uuid, boolean, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reprocess_all_products(integer, uuid, boolean, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.reprocess_product_materials(integer, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reprocess_product_materials(integer, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.reprocess_product_materials(integer, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reprocess_product_materials(integer, uuid, uuid) TO service_role;

COMMENT ON FUNCTION public.reprocess_all_automations(integer, uuid, uuid) IS
  'Reaplica tags, propriedades, selo ECO, selo Feminino e datas comemorativas em produtos existentes, em lotes por id (p_after_id/next_cursor, máx 500). Exige admin. Usada em /admin/infra-ops > Reprocessar catálogo.';
COMMENT ON FUNCTION public.reprocess_all_products(integer, uuid, boolean, uuid) IS
  'Classifica produtos sem categoria (ou todos, com p_force_reclassify), vincula materiais e calcula preço, em lotes por id (p_after_id/next_cursor, máx 500). Exige admin. Usada em /admin/infra-ops > Reprocessar catálogo.';
COMMENT ON FUNCTION public.reprocess_product_materials(integer, uuid, uuid) IS
  'Vincula materiais a produtos que ainda não têm nenhum (todos os fornecedores quando p_supplier_id é NULL), em lotes por id (p_after_id/next_cursor, máx 500). Exige admin. Usada em /admin/infra-ops > Reprocessar catálogo.';
