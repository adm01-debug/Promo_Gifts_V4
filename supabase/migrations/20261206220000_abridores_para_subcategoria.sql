-- Migration: 20261206220000_abridores_para_subcategoria
-- Rollback: supabase/rollbacks/20261206220000_rollback.sql
--
-- A 20261205151500 tirou 7 abridores de Squeeze | Garrafas e os pôs na categoria-mae
-- "BAR | COZINHA". Existe a subcategoria "BAR | COZINHA > ABRIDORES", que e onde eles ficam
-- (decisao do dono em 06/12/2026; _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/
-- 13-O-QUE-FOI-DEFINIDO.md, secao 10, pergunta 8).
--
-- - So move quem ainda esta em "BAR | COZINHA" (se alguem ja mudou, nao mexe).
-- - Mesmo metodo da 20261205151500: category_id e main_category_id; a nova categoria
--   vira a principal em product_category_assignments, as outras ficam como secundarias.
-- - A trava de category_id pelo gatilho fn_products_capture_manual_edits e mantida de
--   proposito (decisao do dono em 06/12: decisao dele aplicada por migration conta como
--   edicao de pessoa).
-- - Copia do estado anterior em public._bkp_categoria_20261206 (rollback).

CREATE TEMP TABLE _alvo_abridores ON COMMIT DROP AS
SELECT DISTINCT ON (p.id) p.id AS product_id, d.id AS nova_categoria
  FROM public.products p
  JOIN public.suppliers s ON s.id = p.supplier_id AND s.name = 'XBZ Brindes'
  JOIN public.categories o ON o.id = p.category_id AND upper(o.full_path_readable) = 'BAR | COZINHA'
  JOIN public.categories d ON upper(d.full_path_readable) = 'BAR | COZINHA > ABRIDORES'
 WHERE p.deleted_at IS NULL
   AND p.sku IN ('13324', '13324B', '01303', '01304', '19049', '18713', '06385');

DO $$
DECLARE v integer;
BEGIN
  SELECT count(*) INTO v FROM _alvo_abridores;
  -- replay (shadow sem dados) nao tem produtos: a conferencia so vale onde ha catalogo
  IF v <> 7 AND EXISTS (SELECT 1 FROM public.products) THEN
    RAISE EXCEPTION 'Esperava 7 abridores em BAR | COZINHA, achou %', v;
  END IF;
END $$;

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_categoria_20261206 AS
SELECT p.id AS product_id, p.category_id, p.main_category_id, p.category_name, p.locked_fields,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('category_id', pca.category_id, 'is_primary', pca.is_primary))
                   FROM public.product_category_assignments pca WHERE pca.product_id = p.id), '[]'::jsonb) AS pca,
       now() AS saved_at
  FROM public.products p JOIN _alvo_abridores a ON a.product_id = p.id;

ALTER TABLE public._bkp_categoria_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_categoria_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_categoria_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_categoria_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_categoria_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_categoria_20261206 IS
  'Copia da categoria dos abridores antes da 20261206220000 (rollback). Sem acesso pelo app.';

UPDATE public.products p
   SET category_id = a.nova_categoria, main_category_id = a.nova_categoria
  FROM _alvo_abridores a
 WHERE p.id = a.product_id;

UPDATE public.product_category_assignments pca
   SET is_primary = false
  FROM _alvo_abridores a
 WHERE pca.product_id = a.product_id AND pca.is_primary AND pca.category_id <> a.nova_categoria;

INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
SELECT a.product_id, a.nova_categoria, true, 0, now() FROM _alvo_abridores a
ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = true;

DO $$
DECLARE v_err integer; v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM _alvo_abridores;
  SELECT count(*) INTO v_err FROM _alvo_abridores a JOIN public.products p ON p.id = a.product_id
   WHERE p.category_id IS DISTINCT FROM a.nova_categoria
      OR NOT EXISTS (SELECT 1 FROM public.product_category_assignments x
                      WHERE x.product_id = a.product_id AND x.category_id = a.nova_categoria AND x.is_primary);
  IF v_err > 0 THEN
    RAISE EXCEPTION '% abridores nao ficaram em BAR | COZINHA > ABRIDORES', v_err;
  END IF;
  RAISE NOTICE 'Abridores movidos para BAR | COZINHA > ABRIDORES: %', v_n;
END $$;
