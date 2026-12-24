-- Migration: 20261209130000_f2x_asia_promote_desativacao_so_pedido_ingest_sem_anon
-- Pacote F2.x (BSG): três correções de função, sem tocar em dado.
--
-- Rollback: supabase/rollbacks/20261209130000_rollback.sql
-- Depende (nesta ordem): 20261209020000 (#4668) e 20261209120000 (#4675). Parte do texto de
-- fn_asia_site_promote_to_gold da #4675 (sem o DELETE de zumbis).
--
-- 1. fn_asia_site_promote_to_gold(int, bool)
--    Causa: o passo (h) gravava products.requires_minimum_order, coluna que NÃO existe em
--    public.products (só existe, como NULL::boolean fixo, na view v_products_public). Com qualquer
--    linha 'standardized' da Asia no escopo a função morria com
--    'column "requires_minimum_order" of relation "products" does not exist'.
--    Equivalente real: products.min_order_quantity (já preenchido na mesma instrução a partir de
--    produtos_site_padronizacao.moq) — "exige mínimo" é só min_order_quantity > 1. Não há coluna
--    nem tabela satélite com esse booleano, então o campo sai do UPDATE. Mais nada muda.
--
-- 2. deactivate_products(uuid[])
--    Causa: fazia UPDATE products SET is_active=false direto, com EXECUTE para PUBLIC/anon.
--    Regra do dono (08/12/2026): produto só é desativado com aprovação humana. Agora a função só
--    cria pedido pendente em product_deactivation_requests, chamando fn_request_product_deactivation
--    (exige admin; recusa produto inexistente, já inativo ou com pedido pendente). Quem não é admin
--    recebe exceção 42501. Assinatura e retorno (void) iguais; nenhum chamador em src/ nem nas edge
--    functions. EXECUTE sai de PUBLIC e de anon; fica para authenticated e service_role.
--
-- 3. fn_ingest_supplier_raw(uuid, text, jsonb, text, text)
--    Causa: EXECUTE para anon (e a função grava em supplier_products_raw). Quem chama é o n8n com
--    service_role (sem chamador em src/ nem em edge function). Só revoga anon/PUBLIC; authenticated
--    e service_role ficam como estavam; o corpo não muda.

-- 1. fn_asia_site_promote_to_gold sem products.requires_minimum_order
CREATE OR REPLACE FUNCTION public.fn_asia_site_promote_to_gold(p_limit integer DEFAULT NULL::integer, p_only_new boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ASIA     uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_linked   int  := 0;
  v_phys     int  := 0;
  v_scalars  int  := 0;
  v_promoted int  := 0;
  v_zombies  int  := 0;
BEGIN

  -- ── STEP -1 (removido em 20261209120000): apagava produtos-zombie (products e
  -- product_variants). Produto não se apaga (regra do dono, 08/12/2026) e os
  -- zumbis já estão inativos, então não há nada a fazer. v_zombies fica em 0 e a chave
  -- 'zombies_removidos' do retorno continua existindo (sempre 0).

  -- ── STEP 0: Vincular product_id via Silver principal
  WITH lnk AS (
    SELECT s.id, p.product_id
    FROM public.produtos_site_padronizacao s
    JOIN public.produtos_padronizacao p
      ON p.supplier_id = s.supplier_id
     AND p.supplier_reference = s.supplier_reference
    WHERE s.supplier_id = v_ASIA
      AND p.product_id IS NOT NULL
      AND s.product_id IS NULL
      AND s.status <> 'rejected'
  )
  UPDATE public.produtos_site_padronizacao t
     SET product_id = lnk.product_id, updated_at = now()
    FROM lnk WHERE t.id = lnk.id;
  GET DIAGNOSTICS v_linked = ROW_COUNT;

  CREATE TEMP TABLE _asia_site_scope ON COMMIT DROP AS
    SELECT s.* FROM public.produtos_site_padronizacao s
    WHERE s.supplier_id = v_ASIA
      AND s.product_id IS NOT NULL
      AND s.status = CASE WHEN p_only_new
                          THEN 'standardized'::public.produtos_padronizacao_status
                          ELSE s.status END
      AND s.status <> 'rejected'
    LIMIT COALESCE(p_limit, 1000000000);

  IF NOT EXISTS (SELECT 1 FROM _asia_site_scope) THEN
    RETURN jsonb_build_object(
      'linked', v_linked, 'note', 'nada_novo', 'zombies_removidos', v_zombies
    );
  END IF;

  -- (e) product_physical: peso + dimensoes (incluindo circumference_cm)
  INSERT INTO public.product_physical (
    product_id, weight_g, height_cm, width_cm, length_cm, circumference_cm
  )
  SELECT
    product_id,
    weight_g::numeric,
    height_cm,
    width_cm,
    depth_cm,
    circumference_cm
  FROM _asia_site_scope
  WHERE weight_g IS NOT NULL OR height_cm IS NOT NULL
     OR width_cm IS NOT NULL  OR depth_cm IS NOT NULL
     OR circumference_cm IS NOT NULL
  ON CONFLICT (product_id) DO UPDATE SET
    weight_g         = COALESCE(public.product_physical.weight_g,         EXCLUDED.weight_g),
    height_cm        = COALESCE(public.product_physical.height_cm,        EXCLUDED.height_cm),
    width_cm         = COALESCE(public.product_physical.width_cm,         EXCLUDED.width_cm),
    length_cm        = COALESCE(public.product_physical.length_cm,        EXCLUDED.length_cm),
    circumference_cm = COALESCE(public.product_physical.circumference_cm, EXCLUDED.circumference_cm),
    updated_at = now();
  GET DIAGNOSTICS v_phys = ROW_COUNT;

  -- (f) products: propagar circumference_cm diretamente na tabela Gold
  -- (fill-only — não sobrescreve valor já preenchido manualmente)
  UPDATE public.products p SET
    circumference_cm = COALESCE(p.circumference_cm, s.circumference_cm),
    updated_at       = now()
  FROM _asia_site_scope s
  WHERE p.id = s.product_id
    AND s.circumference_cm IS NOT NULL
    AND p.circumference_cm IS NULL;

  -- (h) products: fill-only escalares WP-exclusive
  UPDATE public.products p SET
    brand                  = COALESCE(p.brand,                  s.brand),
    min_order_quantity     = COALESCE(p.min_order_quantity,     s.moq),
    min_quantity           = COALESCE(p.min_quantity,           s.min_quantity),
    sale_price             = COALESCE(p.sale_price,             s.sale_price),
    is_on_sale             = COALESCE(p.is_on_sale,             s.is_on_sale),
    suggested_price        = COALESCE(p.suggested_price,        s.regular_price),
    updated_at             = now()
  FROM _asia_site_scope s
  WHERE p.id = s.product_id
    AND (s.brand IS NOT NULL OR s.moq IS NOT NULL
      OR s.sale_price IS NOT NULL OR s.regular_price IS NOT NULL
      OR s.is_on_sale IS NOT NULL);
  GET DIAGNOSTICS v_scalars = ROW_COUNT;

  -- Marcar promovidas
  UPDATE public.produtos_site_padronizacao t
     SET status      = 'promoted'::public.produtos_padronizacao_status,
         promoted_at = now(),
         updated_at  = now()
   WHERE t.id IN (SELECT id FROM _asia_site_scope);
  GET DIAGNOSTICS v_promoted = ROW_COUNT;

  RETURN jsonb_build_object(
    'linked',            v_linked,
    'physical',          v_phys,
    'scalars',           v_scalars,
    'promoted',          v_promoted,
    'zombies_removidos', v_zombies
  );
END;
$function$;

-- 2. deactivate_products só cria pedido de desativação
CREATE OR REPLACE FUNCTION public.deactivate_products(ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_id  uuid;
  v_res jsonb;
BEGIN
  IF ids IS NULL OR cardinality(ids) = 0 THEN
    RETURN;
  END IF;

  FOR v_id IN SELECT DISTINCT u FROM unnest(ids) AS u WHERE u IS NOT NULL LOOP
    v_res := public.fn_request_product_deactivation(
      v_id,
      'Desativação pedida em lote (deactivate_products)',
      'manual',
      NULL
    );
    IF v_res->>'error' = 'acesso_negado' THEN
      RAISE EXCEPTION 'somente administrador pode pedir a desativação de produto'
        USING ERRCODE = '42501',
              HINT = 'O pedido fica pendente em /admin/descontinuados até um humano aprovar.';
    END IF;
    -- produto_nao_encontrado, produto_ja_inativo e ja_existe_solicitacao_pendente: nada a criar.
  END LOOP;
END;
$function$;

COMMENT ON FUNCTION public.deactivate_products(uuid[]) IS
  'Cria pedido de desativação (product_deactivation_requests) para cada id; NÃO desativa. Exige admin (via fn_request_product_deactivation). Um humano aprova em /admin/descontinuados. Regra do dono 08/12/2026.';

REVOKE ALL ON FUNCTION public.deactivate_products(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.deactivate_products(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.deactivate_products(uuid[]) TO authenticated, service_role;

-- 3. fn_ingest_supplier_raw sem anon
REVOKE ALL ON FUNCTION public.fn_ingest_supplier_raw(uuid, text, jsonb, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_ingest_supplier_raw(uuid, text, jsonb, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_ingest_supplier_raw(uuid, text, jsonb, text, text) TO authenticated, service_role;
