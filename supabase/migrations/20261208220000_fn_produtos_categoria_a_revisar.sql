-- Migration: 20261208220000_fn_produtos_categoria_a_revisar
-- Fila da tela de admin "Categoria a revisar" (/admin/categoria-a-revisar), etapa 5b da
-- padronização de categorias aprovada pelo dono.
--
-- Rollback: supabase/rollbacks/20261208220000_rollback.sql
-- (DROP FUNCTION public.fn_produtos_categoria_a_revisar(uuid, text, integer, integer);
--  nenhum dado é tocado.)
--
-- Causa: produto parado em categoria-mãe (categoria que tem subcategoria ativa) ou sem
-- categoria não aparece na subcategoria certa do catálogo. Não havia tela que listasse
-- esses produtos para uma pessoa escolher a subcategoria final. Medido na cópia local
-- (backup de 2026-12-02): 3.743 produtos ativos nessa situação.
--
-- Fila: produto com is_active e deleted_at IS NULL cujo category_id é NULL ou aponta
-- para categoria com pelo menos uma filha ativa (categories.parent_id, is_active).
-- Filtros opcionais: fornecedor (uuid) e busca (nome, SKU ou SKU Promo, sem diferenciar
-- maiúsculas). `total` é a contagem da fila inteira com os mesmos filtros, para paginar.
-- Ordem: fornecedor, nome, id (id desempata para a paginação ser estável).
--
-- SECURITY INVOKER: a função só lê o que o próprio admin já lê (products, categories e as
-- colunas id/name de suppliers com GRANT para authenticated). Ainda assim exige
-- is_admin_or_above(auth.uid()) logo na entrada, porque a fila é ferramenta de admin.
-- A gravação da categoria escolhida é feita pela tela no mesmo caminho do cadastro de
-- produto (UPDATE em products.category_id); os gatilhos trg_sync_category_assignment e
-- trg_aa_capture_manual_edits cuidam do resto.
--
-- Consumidor no front: src/hooks/products/useCategoryReviewQueue.ts.

CREATE OR REPLACE FUNCTION public.fn_produtos_categoria_a_revisar(
  p_fornecedor uuid DEFAULT NULL,
  p_busca text DEFAULT NULL,
  p_limite integer DEFAULT 100,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  product_id uuid,
  sku text,
  nome text,
  fornecedor text,
  imagem text,
  categoria_id uuid,
  categoria_caminho text,
  qtd_subcategorias integer,
  total bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_busca  text := NULLIF(btrim(COALESCE(p_busca, '')), '');
  v_limite integer := LEAST(GREATEST(COALESCE(p_limite, 100), 1), 500);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_padrao text;
BEGIN
  IF NOT COALESCE(public.is_admin_or_above(auth.uid()), false) THEN
    RAISE EXCEPTION 'Acesso negado: só administradores revisam categoria de produto.'
      USING ERRCODE = '42501';
  END IF;

  IF v_busca IS NOT NULL THEN
    -- Busca literal: % e _ digitados não viram curinga.
    v_padrao := '%' || replace(replace(replace(v_busca, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  RETURN QUERY
  WITH filhas AS (
    SELECT c.parent_id, count(*)::integer AS qtd
      FROM categories c
     WHERE c.is_active
       AND c.parent_id IS NOT NULL
     GROUP BY c.parent_id
  ),
  fila AS (
    SELECT p.id,
           p.sku::text                   AS sku,
           p.name::text                  AS nome,
           s.name::text                  AS fornecedor,
           p.primary_image_url::text     AS imagem,
           p.category_id,
           cat.full_path_readable::text  AS categoria_caminho,
           COALESCE(f.qtd, 0)            AS qtd_subcategorias
      FROM products p
      LEFT JOIN filhas f      ON f.parent_id = p.category_id
      LEFT JOIN categories cat ON cat.id = p.category_id
      LEFT JOIN suppliers s   ON s.id = p.supplier_id
     WHERE p.is_active
       AND p.deleted_at IS NULL
       AND (p.category_id IS NULL OR f.qtd IS NOT NULL)
       AND (p_fornecedor IS NULL OR p.supplier_id = p_fornecedor)
       AND (
         v_padrao IS NULL
         OR p.name ILIKE v_padrao
         OR p.sku ILIKE v_padrao
         OR p.sku_promo::text ILIKE v_padrao
       )
  )
  SELECT fila.id,
         fila.sku,
         fila.nome,
         fila.fornecedor,
         fila.imagem,
         fila.category_id,
         fila.categoria_caminho,
         fila.qtd_subcategorias,
         count(*) OVER ()::bigint
    FROM fila
   ORDER BY fila.fornecedor NULLS LAST, fila.nome, fila.id
   LIMIT v_limite
  OFFSET v_offset;
END;
$$;

COMMENT ON FUNCTION public.fn_produtos_categoria_a_revisar(uuid, text, integer, integer) IS
  'Fila "Categoria a revisar": produtos ativos sem categoria ou parados em categoria-mãe '
  '(com subcategoria ativa), com filtro por fornecedor e busca, paginada. Só admin '
  '(is_admin_or_above); SECURITY INVOKER; EXECUTE só para authenticated.';

REVOKE ALL ON FUNCTION public.fn_produtos_categoria_a_revisar(uuid, text, integer, integer) FROM PUBLIC;

DO $$
BEGIN
  -- Roles do Supabase podem não existir num banco efêmero (teste local, CI).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_produtos_categoria_a_revisar(uuid, text, integer, integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_produtos_categoria_a_revisar(uuid, text, integer, integer) TO authenticated;
  END IF;
END
$$;
