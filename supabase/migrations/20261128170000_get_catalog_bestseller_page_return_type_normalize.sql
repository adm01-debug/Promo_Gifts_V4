-- Alinha a assinatura de public.get_catalog_bestseller_page ao estado real do banco.
--
-- A 20260627155804 (linha 131) declara ``RETURNS SETOF public.v_products_public``, mas o
-- Postgres normalizou o tipo de retorno e o catalogo vivo responde
-- ``RETURNS SETOF v_products_public``. O db diff compara definicao por definicao e
-- acusava os dois como objetos diferentes, o que reprovava o Gate E40 em qualquer PR
-- que tocasse arquivos de schema.
--
-- Recriar com o tipo de retorno normalizado e a unica forma de zerar a diferenca:
-- o tipo de retorno de uma funcao PL/pgSQL nao tem ALTER. Corpo, DEFAULTs,
-- search_path, SECURITY DEFINER e grants sao identicos aos do catalogo vivo
-- (evidencia: run 46168507039 do db-schema-drift-check, artifact
-- schema-reconciliation-evidence, schema_drift.clean = 1 objeto).
CREATE OR REPLACE FUNCTION public.get_catalog_bestseller_page(p_sort text DEFAULT 'best-seller-supplier'::text, p_limit integer DEFAULT 500, p_offset integer DEFAULT 0)
 RETURNS SETOF v_products_public
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
-- fix_version: v_products_public_v2_20260627
-- Recriada após DROP CASCADE da view v_products_public (tipo de retorno atualizado)
DECLARE
  v_limit  integer := GREATEST(COALESCE(p_limit, 500), 0);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_sql    text;
BEGIN
  IF p_sort = 'best-seller-supplier' THEN
    v_sql := '
      SELECT vp.*
      FROM public.v_products_public vp
      LEFT JOIN public.mv_product_intelligence mi ON mi.product_id = vp.id
      WHERE vp.active = true
      ORDER BY COALESCE(mi.turnover_score, 0) DESC NULLS LAST, vp.name ASC, vp.id ASC
      LIMIT ' || v_limit || ' OFFSET ' || v_offset;

  ELSIF p_sort = 'best-seller-promo' THEN
    v_sql := '
      SELECT vp.*
      FROM public.v_products_public vp
      LEFT JOIN (
        SELECT product_id AS pid, sum(COALESCE(quantity, 1)) AS promo_qty
        FROM public.quote_items
        WHERE product_id IS NOT NULL
        GROUP BY product_id
      ) qs ON qs.pid = vp.id
      WHERE vp.active = true
      ORDER BY
        COALESCE(qs.promo_qty, 0) DESC NULLS LAST,
        COALESCE(vp.is_bestseller, false) DESC,
        vp.name ASC, vp.id ASC
      LIMIT ' || v_limit || ' OFFSET ' || v_offset;

  ELSE
    v_sql := '
      SELECT vp.*
      FROM public.v_products_public vp
      WHERE vp.active = true
      ORDER BY vp.name ASC, vp.id ASC
      LIMIT ' || v_limit || ' OFFSET ' || v_offset;
  END IF;

  RETURN QUERY EXECUTE v_sql;
END;
$function$;


-- Preserva o contrato de execucao exposto pelo catalogo vivo.
REVOKE ALL ON FUNCTION public.get_catalog_bestseller_page(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_catalog_bestseller_page(text, integer, integer)
  TO anon, authenticated, service_role;