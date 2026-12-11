CREATE OR REPLACE FUNCTION public.fn_padronizacao_decidir_categoria(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  s              public.produtos_padronizacao%ROWTYPE;
  v_pid          uuid;
  v_locked       text[];
  v_existing_cat uuid    := NULL;
  v_cat_id       uuid    := NULL;
  v_raw          jsonb;
  v_pca_cat      uuid    := NULL;
  v_via_nome     boolean := false;
  v_final        uuid;
  v_origem       text;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT id, locked_fields, category_id INTO v_pid, v_locked, v_existing_cat
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  v_locked := COALESCE(v_locked, '{}');

  IF 'category_id' = ANY(v_locked) THEN
    -- trava humana no produto: a categoria e a que ele ja tem; a promocao nao a sobrescreve
    v_final  := v_existing_cat;
    v_origem := 'humano';
  ELSIF s.categoria_origem = 'humano' AND s.categoria_id IS NOT NULL THEN
    -- escolha feita na propria Prata: vale como esta
    RETURN s.categoria_id;
  ELSE
    -- Categoria pelo de-para do fornecedor (20261208210000; leitura dos codigos em fn_depara_categoria desde a
    -- 20261208230000). Le todos os codigos do campo de categoria do fornecedor, no formato de cada um
    -- (supplier_field_mappings.transform_type), ignora os codigos marcados em
    -- supplier_categories.ignorar_na_categorizacao (vitrines comerciais e codigos que misturam tipos de
    -- produto) e fica com o destino mais especifico (nivel mais fundo; empate: ordem do fornecedor).
    IF NOT ('category_id' = ANY(v_locked)) THEN
      BEGIN
        IF s.raw_id IS NOT NULL THEN
          SELECT spr.raw_data INTO v_raw FROM public.supplier_products_raw spr WHERE spr.id = s.raw_id;
        END IF;
        v_cat_id := public.fn_depara_categoria(s.supplier_id, v_raw, to_jsonb(s));
      EXCEPTION WHEN OTHERS THEN
        -- nao derruba a importacao, mas deixa rastro no log do banco (antes era engolido em silencio)
        RAISE WARNING 'fn_promote_padronizacao: de-para de categoria falhou (padronizacao %): %', p_id, SQLERRM;
        v_cat_id := NULL;
      END;
    END IF;

    -- O de-para so aprofunda: com categoria atual, so aceita destino que fique EMBAIXO dela (mais
    -- especifico, mesmo ramo). Nunca tira produto de subcategoria final, nunca sobe de nivel e nunca
    -- troca de ramo sozinho; o que nao chega a uma subcategoria final fica para revisao humana.
    -- "Outros" (c0000000-...0000, sem subcategorias) e categoria desativada contam como SEM categoria:
    -- senao o produto que caiu ali nunca sai, mesmo depois de cadastrar o codigo do fornecedor.
    IF v_cat_id IS NOT NULL AND v_existing_cat IS NOT NULL AND v_cat_id <> v_existing_cat
       AND v_existing_cat <> 'c0000000-0000-0000-0000-000000000000'::uuid
       AND EXISTS (SELECT 1 FROM public.categories ce WHERE ce.id = v_existing_cat AND ce.is_active)
       AND NOT EXISTS (
         WITH RECURSIVE acima AS (
           SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id = v_cat_id
           UNION ALL
           SELECT c.id, c.parent_id, a.n + 1 FROM public.categories c JOIN acima a ON c.id = a.parent_id WHERE a.n < 20
         )
         SELECT 1 FROM acima WHERE acima.parent_id = v_existing_cat
       ) THEN
      v_cat_id := NULL;
    END IF;

    -- A categoria principal escolhida por uma pessoa (PCA is_primary, curadoria) tambem vence o de-para:
    -- o destino so vale se estiver na mesma linha dela (acima, igual ou embaixo). Sem isso o de-para
    -- aprofundava category_id para um ramo irmao do da PCA (ex.: Bar | Cozinha -> Kit Queijo com a PCA em
    -- Artigos | Vinho) e o produto ficava com category_id e PCA divergentes (achado B2/G-09).
    IF v_cat_id IS NOT NULL THEN
      SELECT pca.category_id INTO v_pca_cat
        FROM public.product_category_assignments pca
        JOIN public.categories cp ON cp.id = pca.category_id AND cp.is_active
       WHERE pca.product_id = v_pid AND pca.is_primary
         AND pca.category_id <> 'c0000000-0000-0000-0000-000000000000'::uuid
       ORDER BY pca.created_at
       LIMIT 1;
      IF v_pca_cat IS NOT NULL AND v_pca_cat <> v_cat_id AND NOT EXISTS (
           WITH RECURSIVE acima AS (
             SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id IN (v_cat_id, v_pca_cat)
             UNION ALL
             SELECT c.id, c.parent_id, a.n + 1 FROM public.categories c JOIN acima a ON c.id = a.parent_id WHERE a.n < 20
           )
           SELECT 1 FROM acima WHERE acima.parent_id IN (v_cat_id, v_pca_cat)
         ) THEN
        v_cat_id := NULL;
      END IF;
    END IF;

    IF v_cat_id IS NULL AND v_existing_cat IS NULL AND NOT ('category_id' = ANY(v_locked)) THEN
      v_cat_id := public.fn_promote_category_fallback(s.name);
      v_via_nome := v_cat_id IS NOT NULL;
    END IF;


    v_final  := COALESCE(v_cat_id, v_existing_cat);
    v_origem := CASE WHEN v_cat_id IS NULL THEN 'regra'
                     WHEN v_via_nome       THEN 'regra'
                     ELSE 'depara' END;
  END IF;

  IF v_final IS NULL THEN
    v_origem := NULL;
  END IF;

  IF s.categoria_id IS DISTINCT FROM v_final OR s.categoria_origem IS DISTINCT FROM v_origem THEN
    PERFORM set_config('app.categoria_decisor', 'on', true);
    UPDATE public.produtos_padronizacao
       SET categoria_id          = v_final,
           categoria_origem      = v_origem,
           categoria_decidida_em = CASE WHEN v_final IS NULL THEN NULL ELSE now() END
     WHERE id = p_id;
    PERFORM set_config('app.categoria_decisor', 'off', true);
  END IF;

  RETURN v_final;
END;
$function$
