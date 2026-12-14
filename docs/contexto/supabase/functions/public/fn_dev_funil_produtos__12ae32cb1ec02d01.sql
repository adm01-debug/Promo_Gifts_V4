CREATE OR REPLACE FUNCTION public.fn_dev_funil_produtos()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH linhas AS (
      SELECT r.supplier_id,
             count(*) AS linhas,
             count(*) FILTER (
               WHERE NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao_variantes v WHERE v.raw_id = r.id)
                 AND NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao p WHERE p.raw_id = r.id)
             ) AS sem_produto
      FROM public.supplier_products_raw r
      GROUP BY r.supplier_id
    ),
    chaves AS (
      SELECT v.supplier_id, v.parent_reference AS ref
      FROM public.produtos_padronizacao_variantes v WHERE v.raw_id IS NOT NULL
      UNION
      SELECT p.supplier_id, p.supplier_reference
      FROM public.produtos_padronizacao p WHERE p.raw_id IS NOT NULL
      UNION
      SELECT r.supplier_id, r.supplier_reference::text
      FROM public.supplier_products_raw r
      WHERE NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao_variantes v WHERE v.raw_id = r.id)
        AND NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao p WHERE p.raw_id = r.id)
    ),
    bronze AS (SELECT supplier_id, count(*) AS n FROM chaves GROUP BY supplier_id),
    prata AS (
      SELECT p.supplier_id,
             count(*) FILTER (WHERE p.status IN ('standardized', 'promoted')) AS padronizado,
             count(DISTINCT p.product_id) FILTER (WHERE p.status = 'promoted') AS promovido,
             count(*) FILTER (WHERE p.status = 'pending') AS pendente,
             count(*) FILTER (WHERE p.status = 'rejected') AS rejeitado
      FROM public.produtos_padronizacao p
      GROUP BY p.supplier_id
    ),
    ouro AS (
      SELECT x.supplier_id,
             count(*) AS ativo,
             count(*) FILTER (WHERE NOT ('sem_imagem' = ANY (x.falta))) AS com_imagem,
             count(*) FILTER (WHERE NOT ('sem_preco' = ANY (x.falta))) AS com_preco,
             count(*) FILTER (WHERE cardinality(x.falta) = 0) AS publicavel
      FROM (
        SELECT DISTINCT ON (pr.id) p.supplier_id,
               public.fn_product_publication_missing(pr.id, pr.primary_image_url, pr.images, pr.sale_price, pr.cost_price) AS falta
        FROM public.produtos_padronizacao p
        JOIN public.products pr ON pr.id = p.product_id
        WHERE p.status = 'promoted'
          AND pr.is_active IS TRUE
          AND COALESCE(pr.is_deleted, false) = false
          AND pr.deleted_at IS NULL
        ORDER BY pr.id
      ) x
      GROUP BY x.supplier_id
    ),
    base AS (
      SELECT s.id AS supplier_id, s.code, s.name, l.linhas, l.sem_produto,
             COALESCE(b.n, 0) AS bronze,
             COALESCE(pa.padronizado, 0) AS padronizado,
             COALESCE(pa.promovido, 0) AS promovido,
             COALESCE(pa.pendente, 0) AS pendente,
             COALESCE(pa.rejeitado, 0) AS rejeitado,
             COALESCE(o.ativo, 0) AS ativo,
             COALESCE(o.com_imagem, 0) AS com_imagem,
             COALESCE(o.com_preco, 0) AS com_preco,
             COALESCE(o.publicavel, 0) AS publicavel
      FROM linhas l
      JOIN public.suppliers s ON s.id = l.supplier_id
      LEFT JOIN bronze b ON b.supplier_id = l.supplier_id
      LEFT JOIN prata pa ON pa.supplier_id = l.supplier_id
      LEFT JOIN ouro o ON o.supplier_id = l.supplier_id
    ),
    etapas AS (
      SELECT bs.supplier_id, e.ordem, e.chave, e.rotulo, e.total, e.referencia,
             GREATEST(e.referencia - e.total, 0) AS perda
      FROM base bs
      CROSS JOIN LATERAL (VALUES
        (1, 'bronze',     'Bronze',                 bs.bronze,      bs.bronze),
        (2, 'padronizado','Padronizado (Prata)',    bs.padronizado, bs.bronze),
        (3, 'promovido',  'Promovido ao Ouro',      bs.promovido,   bs.padronizado),
        (4, 'ativo',      'Ativo no site',          bs.ativo,       bs.promovido),
        (5, 'com_imagem', 'Com imagem',             bs.com_imagem,  bs.ativo),
        (6, 'com_preco',  'Com preço',              bs.com_preco,   bs.ativo),
        (7, 'publicavel', 'Publicável (imagem e preço)', bs.publicavel, bs.ativo)
      ) AS e(ordem, chave, rotulo, total, referencia)
    ),
    trava AS (
      SELECT DISTINCT ON (supplier_id) supplier_id, chave, rotulo, perda
      FROM etapas
      WHERE chave <> 'publicavel' AND perda > 0
      ORDER BY supplier_id, perda DESC, ordem
    )
    SELECT jsonb_build_object(
      'gerado_em', now(),
      'fornecedores', COALESCE(jsonb_agg(
        jsonb_build_object(
          'supplier_id', bs.supplier_id,
          'codigo', bs.code,
          'nome', bs.name,
          'linhas_bronze', bs.linhas,
          'linhas_bronze_sem_produto', bs.sem_produto,
          'pad_pendente', bs.pendente,
          'pad_rejeitado', bs.rejeitado,
          'etapas', (SELECT jsonb_agg(jsonb_build_object(
                        'chave', e.chave, 'rotulo', e.rotulo, 'total', e.total,
                        'referencia', e.referencia, 'perda', e.perda) ORDER BY e.ordem)
                     FROM etapas e WHERE e.supplier_id = bs.supplier_id),
          'trava', (SELECT jsonb_build_object('chave', t.chave, 'rotulo', t.rotulo, 'perda', t.perda)
                    FROM trava t WHERE t.supplier_id = bs.supplier_id)
        ) ORDER BY bs.bronze DESC, bs.code), '[]'::jsonb)
    )
    FROM base bs
  );
END;
$function$
