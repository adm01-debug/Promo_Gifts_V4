-- Migration: 20261209210000_f4c_pedidos_desativacao_fantasmas_refp_asia
-- Rollback: supabase/rollbacks/20261209210000_rollback.sql
--
-- Pacote F4c (BSG). Decisao do dono (09/12/2026): criar PEDIDOS de desativacao PENDENTES para os produtos
-- fantasma "REFP" da Asia Import. Quem desativa e o dono, na tela /admin/descontinuados.
--
-- Causa dos fantasmas: fn_derive_parent_ref dava como pai "<referencia>P" para a linha da API oficial da Asia
-- (grao pai, lista `variacoes`), criando um produto de 1 variante (sku ASIA-<ref>) ao lado do produto real, que ja
-- tem as variantes por cor (ASIA-<ref>-<cor>). Corrigido na #4682; os fantasmas ja criados continuam no catalogo.
--
-- Esta migration SO INSERE pedidos em product_deactivation_requests com status 'pending'. NAO desativa nada,
-- NAO liga app.deactivation_approved, NAO mexe em products. O gatilho da #4669 (trg_pdr_exige_aprovador_humano)
-- exige pessoa so para status approved/executed; INSERT pending passa sem usuario.
--
-- Criterio do fantasma (todos juntos):
--   1. produto da Asia Import (supplier_id d2734e23-d633-4819-bb15-e51aa44e2118), nao excluido;
--   2. supplier_reference termina em 'P' e tem exatamente 1 variante, de sku 'ASIA-' || <referencia sem o P final>
--      (a assinatura que o fallback "<ref>P" de fn_derive_parent_ref deixava);
--   3. existe produto REAL equivalente: outro produto da Asia, nao excluido e ATIVO, com supplier_reference igual a
--      <referencia sem o P final> e com variante por cor (sku 'ASIA-<ref>-%' ou '<ref>-%').
--      Nao e fantasma: o "<ref>P" cujo "real" e outro "<ref>P" (ex.: BAC014P x BAC014PP sao itens diferentes da
--      Asia, com medidas diferentes) nem o "<ref>P" que e o unico produto da referencia.
-- Ja inativo nao ganha pedido (so e contado). Nao duplica: pula produto com pedido pendente/aprovado e produto que
-- uma pessoa ja recusou desativar. Rodar de novo nao cria nada.
--
-- Alem dos fantasmas, um pedido para o produto Asia 'CPNP' (decisao do dono, 09/12/2026; analise 20, classe (b)):
-- ativo, mas a ref 'CPN' saiu da API da Asia (Bronze supplier_products_raw parado). Achado por fornecedor + ref, sem id
-- fixo; mesmas regras de nao duplicar; nao e criado se a ref voltou a aparecer no Bronze nos ultimos 30 dias.
--
-- Marca dos pedidos desta migration (usada pelo rollback): requested_by_name = 'F4c fantasmas REFP Asia (20261209210000)'.

DO $f4c$
DECLARE
  c_asia   CONSTANT uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  c_marca  CONSTANT text := 'F4c fantasmas REFP Asia (20261209210000)';
  v_assin      int;
  v_com_real   int;
  v_ativos     int;
  v_inativos   int;
  v_real_inat  int;
  v_ja_tem     int;
  v_criados    int;
  v_cpnp       int;
  v_cpnp_data  text;
BEGIN
  CREATE TEMP TABLE _f4c_fantasmas ON COMMIT DROP AS
  SELECT g.id AS product_id, g.supplier_id, g.supplier_reference, g.name AS product_name, g.is_active,
         g.organization_id,
         r.sku AS real_sku, r.is_active AS real_ativo
    FROM public.products g
    LEFT JOIN LATERAL (
         SELECT r.sku, r.is_active
           FROM public.products r
          WHERE r.supplier_id = c_asia
            AND r.id <> g.id
            AND r.supplier_reference = left(g.supplier_reference, -1)
            AND r.is_deleted IS NOT TRUE AND r.deleted_at IS NULL
            AND EXISTS (SELECT 1 FROM public.product_variants rv
                         WHERE rv.product_id = r.id
                           AND (rv.sku LIKE 'ASIA-' || left(g.supplier_reference, -1) || '-%'
                                OR rv.sku LIKE left(g.supplier_reference, -1) || '-%'))
          ORDER BY r.is_active DESC, r.sku
          LIMIT 1) r ON true
   WHERE g.supplier_id = c_asia
     AND g.is_deleted IS NOT TRUE AND g.deleted_at IS NULL
     AND g.supplier_reference ~ 'P$'
     AND (SELECT count(*) FROM public.product_variants v WHERE v.product_id = g.id) = 1
     AND EXISTS (SELECT 1 FROM public.product_variants v
                  WHERE v.product_id = g.id AND v.sku = 'ASIA-' || left(g.supplier_reference, -1));

  SELECT count(*) INTO v_assin FROM _f4c_fantasmas;
  SELECT count(*) INTO v_com_real  FROM _f4c_fantasmas WHERE real_sku IS NOT NULL;
  SELECT count(*) INTO v_real_inat FROM _f4c_fantasmas WHERE real_sku IS NOT NULL AND real_ativo IS NOT TRUE;
  SELECT count(*) INTO v_inativos  FROM _f4c_fantasmas WHERE real_sku IS NOT NULL AND real_ativo AND is_active IS NOT TRUE;
  SELECT count(*) INTO v_ativos    FROM _f4c_fantasmas WHERE real_sku IS NOT NULL AND real_ativo AND is_active;

  WITH novos AS (
    INSERT INTO public.product_deactivation_requests
      (product_id, supplier_id, supplier_reference, product_name, reason, reason_code, notes,
       requested_by_name, status, organization_id)
    SELECT f.product_id, f.supplier_id, f.supplier_reference, f.product_name,
           'Produto fantasma REFP da Asia: duplica ' || f.real_sku,
           'catalog_cleanup',
           'Criado pela migration 20261209210000 (F4c). O produto (' || f.supplier_reference
             || ', 1 variante ASIA-' || left(f.supplier_reference, -1) || ') nasceu do pai "<ref>P" que a importacao da Asia gerava'
             || ' ao lado do produto real ' || f.real_sku || ', que ja tem as variantes por cor. Corrigido na PR #4682.'
             || ' So e desativado se uma pessoa aprovar em /admin/descontinuados.',
           c_marca, 'pending',
           COALESCE(f.organization_id, '5db5aee1-064b-4ef4-9193-345dcd8274ea'::uuid)
      FROM _f4c_fantasmas f
     WHERE f.real_sku IS NOT NULL
       AND f.real_ativo
       AND f.is_active
       AND NOT EXISTS (SELECT 1 FROM public.product_deactivation_requests r
                        WHERE r.product_id = f.product_id
                          AND (r.status IN ('pending', 'approved')
                               OR (r.status = 'rejected' AND r.rejected_by IS NOT NULL)))
    RETURNING 1
  )
  SELECT count(*) INTO v_criados FROM novos;

  v_ja_tem := v_ativos - v_criados;

  -- CPNP: ativo e fora da API (Bronze da ref 'CPN' parado ha mais de 30 dias).
  SELECT to_char(max(b.updated_at), 'DD/MM/YYYY') INTO v_cpnp_data
    FROM public.supplier_products_raw b
   WHERE b.supplier_id = c_asia AND b.supplier_reference = 'CPN';

  WITH novos AS (
    INSERT INTO public.product_deactivation_requests
      (product_id, supplier_id, supplier_reference, product_name, reason, reason_code, notes,
       requested_by_name, status, organization_id)
    SELECT p.id, p.supplier_id, p.supplier_reference, p.name,
           'Produto Asia fora da API do fornecedor (ref CPN não vem mais desde '
             || COALESCE(v_cpnp_data, 'data desconhecida') || ')',
           'catalog_cleanup',
           'Criado pela migration 20261209210000 (F4c), decisão do dono de 09/12/2026 (análise 20, classe b). O produto '
             || p.supplier_reference || ' está ativo, mas a ref CPN deixou de vir da API oficial da Asia.'
             || ' Só é desativado se uma pessoa aprovar em /admin/descontinuados.',
           c_marca, 'pending',
           COALESCE(p.organization_id, '5db5aee1-064b-4ef4-9193-345dcd8274ea'::uuid)
      FROM public.products p
     WHERE p.supplier_id = c_asia
       AND p.supplier_reference = 'CPNP'
       AND p.is_active
       AND p.is_deleted IS NOT TRUE AND p.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.supplier_products_raw b
                        WHERE b.supplier_id = c_asia AND b.supplier_reference = 'CPN'
                          AND b.updated_at > now() - interval '30 days')
       AND NOT EXISTS (SELECT 1 FROM public.product_deactivation_requests r
                        WHERE r.product_id = p.id
                          AND (r.status IN ('pending', 'approved')
                               OR (r.status = 'rejected' AND r.rejected_by IS NOT NULL)))
    RETURNING 1
  )
  SELECT count(*) INTO v_cpnp FROM novos;

  RAISE NOTICE '[20261209210000] fantasmas pela assinatura (ref terminada em P, 1 variante ASIA-<ref>): %', v_assin;
  RAISE NOTICE '[20261209210000] com produto real equivalente: % (real inativo, sem pedido: %)', v_com_real, v_real_inat;
  RAISE NOTICE '[20261209210000] fantasma ativo com real ativo: % | fantasma ja inativo (sem pedido): %', v_ativos, v_inativos;
  DROP TABLE _f4c_fantasmas;

  RAISE NOTICE '[20261209210000] pedidos pendentes criados: % | ja tinham pedido pendente/aprovado ou recusa de pessoa: %', v_criados, v_ja_tem;
  RAISE NOTICE '[20261209210000] pedido pendente do CPNP criado: % (Bronze da ref CPN desde %)', v_cpnp, COALESCE(v_cpnp_data, 'sem registro');
END
$f4c$;
