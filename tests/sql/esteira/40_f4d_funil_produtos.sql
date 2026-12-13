-- Cenário 40 (F4d do plano BSG): RPC fn_dev_funil_produtos (painel do funil Bronze -> Prata -> Ouro por fornecedor).
-- Somente leitura, sem fixture: mede o banco como ele está. Exige a migration 20261211070000 (use APLICAR=... no run.sh
-- enquanto ela não estiver na cópia; sem a função todos os blocos viram FAIL, nunca "ok").
-- Mede: função existe/SECURITY DEFINER; anon sem EXECUTE; não-dev recebe 42501; os 4 fornecedores vêm com os 7 estágios;
-- estágios não crescem (cada um <= referência); números batem com contagens diretas escritas à parte; trava = maior perda;
-- tempo < 2 s.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_dev uuid; v_res jsonb; v_err text; v_t0 timestamptz; v_ms numeric; v_sql text;
  v_f jsonb; v_e jsonb; v_cod text; v_ok boolean; v_det text; v_n int;
  v_dir record; v_m jsonb; v_max int; v_trava int;
BEGIN
  SELECT ur.user_id INTO v_dev FROM public.user_roles ur WHERE ur.role::text = 'dev' LIMIT 1;

  -- 40.1 função existe, SECURITY DEFINER, search_path fixo
  BEGIN
    SELECT p.prosecdef AND p.provolatile = 's' AND EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')
      INTO v_ok FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'fn_dev_funil_produtos' AND p.pronargs = 0;
    PERFORM pg_temp.rpt('global', '40.1 existe, SECURITY DEFINER, STABLE, search_path fixo', COALESCE(v_ok, false));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '40.1 existe', SQLERRM); END;

  -- 40.2 anon e PUBLIC sem EXECUTE; authenticated com EXECUTE (a guarda interna barra quem não é dev)
  BEGIN
    v_ok := NOT has_function_privilege('anon', 'public.fn_dev_funil_produtos()', 'EXECUTE')
        AND has_function_privilege('authenticated', 'public.fn_dev_funil_produtos()', 'EXECUTE')
        AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
                         WHERE p.oid = 'public.fn_dev_funil_produtos()'::regprocedure AND a.grantee = 0);
    PERFORM pg_temp.rpt('global', '40.2 anon/PUBLIC sem EXECUTE, authenticated com EXECUTE', v_ok);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '40.2 grants', SQLERRM); END;

  -- 40.3 anon e usuário autenticado que não é dev não leem
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    BEGIN PERFORM public.fn_dev_funil_produtos(); v_err := 'executou sem erro';
    EXCEPTION WHEN OTHERS THEN v_err := SQLSTATE; END;
    EXECUTE 'RESET ROLE';
    PERFORM pg_temp.rpt('global', '40.3 não-dev recebe 42501', v_err = '42501', 'resultado: ' || v_err);
    PERFORM set_config('request.jwt.claims', '', true);
    EXECUTE 'SET LOCAL ROLE anon';
    BEGIN PERFORM public.fn_dev_funil_produtos(); v_err := 'executou sem erro';
    EXCEPTION WHEN OTHERS THEN v_err := SQLSTATE; END;
    EXECUTE 'RESET ROLE';
    PERFORM pg_temp.rpt('global', '40.3b anon recebe 42501 (sem EXECUTE)', v_err = '42501', 'resultado: ' || v_err);
  EXCEPTION WHEN OTHERS THEN
    BEGIN EXECUTE 'RESET ROLE'; EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM pg_temp.erro('global', '40.3 não-dev', SQLERRM);
  END;

  -- Chamada como dev (preparo dos blocos seguintes)
  IF v_dev IS NULL THEN
    PERFORM pg_temp.skip('global', '40.4-40.8', 'a cópia não tem usuário com papel dev');
    RETURN;
  END IF;
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_dev, 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    v_t0 := clock_timestamp();
    v_res := public.fn_dev_funil_produtos();
    v_ms := extract(epoch FROM clock_timestamp() - v_t0) * 1000;
    EXECUTE 'RESET ROLE';
  EXCEPTION WHEN OTHERS THEN
    BEGIN EXECUTE 'RESET ROLE'; EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM pg_temp.erro('global', '40.4 chamada como dev', SQLERRM);
    RETURN;
  END;

  -- 40.4 tempo
  PERFORM pg_temp.rpt('global', '40.4 tempo < 2 s', v_ms < 2000, round(v_ms) || ' ms');

  FOREACH v_cod IN ARRAY pg_temp.fornecedores() LOOP
    BEGIN
      SELECT f INTO v_f FROM jsonb_array_elements(v_res -> 'fornecedores') f WHERE f ->> 'codigo' = v_cod;
      -- 40.5 fornecedor presente com os 7 estágios na ordem
      v_ok := v_f IS NOT NULL AND jsonb_array_length(v_f -> 'etapas') = 7
          AND (SELECT string_agg(e ->> 'chave', ',' ORDER BY o) FROM jsonb_array_elements(v_f -> 'etapas') WITH ORDINALITY t(e, o))
              = 'bronze,padronizado,promovido,ativo,com_imagem,com_preco,publicavel';
      PERFORM pg_temp.rpt(v_cod, '40.5 fornecedor com os 7 estágios em ordem', v_ok);
      CONTINUE WHEN v_f IS NULL;

      -- 40.6 nenhum estágio maior que a sua referência (bronze >= padronizado >= promovido >= ativo >= imagem/preço >= publicável)
      SELECT count(*) INTO v_n FROM jsonb_array_elements(v_f -> 'etapas') e
       WHERE (e ->> 'total')::int > (e ->> 'referencia')::int OR (e ->> 'perda')::int <> (e ->> 'referencia')::int - (e ->> 'total')::int;
      v_m := (SELECT jsonb_object_agg(e ->> 'chave', (e ->> 'total')::int) FROM jsonb_array_elements(v_f -> 'etapas') e);
      v_ok := v_n = 0 AND (v_m ->> 'publicavel')::int <= LEAST((v_m ->> 'com_imagem')::int, (v_m ->> 'com_preco')::int);
      PERFORM pg_temp.rpt(v_cod, '40.6 estágios não crescem', v_ok, v_m::text);

      -- 40.7 números batem com contagens diretas (SQL escrito à parte, sem chamar fn_product_publication_missing)
      SELECT
        count(DISTINCT ch.ref) FILTER (WHERE true),
        0 INTO v_n, v_max
      FROM (
        SELECT v.parent_reference AS ref FROM public.produtos_padronizacao_variantes v
         WHERE v.supplier_id = pg_temp.sup(v_cod) AND v.raw_id IS NOT NULL
        UNION SELECT p.supplier_reference FROM public.produtos_padronizacao p
         WHERE p.supplier_id = pg_temp.sup(v_cod) AND p.raw_id IS NOT NULL
        UNION SELECT r.supplier_reference::text FROM public.supplier_products_raw r
         WHERE r.supplier_id = pg_temp.sup(v_cod)
           AND NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao_variantes v WHERE v.raw_id = r.id)
           AND NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao p WHERE p.raw_id = r.id)
      ) ch;
      SELECT jsonb_build_object(
          'bronze', v_n,
          'padronizado', count(*) FILTER (WHERE p.status IN ('standardized', 'promoted')),
          'promovido', count(DISTINCT p.product_id) FILTER (WHERE p.status = 'promoted'),
          'ativo', count(DISTINCT p.product_id) FILTER (WHERE p.status = 'promoted' AND pr.is_active AND NOT pr.is_deleted AND pr.deleted_at IS NULL),
          'com_imagem', count(DISTINCT p.product_id) FILTER (WHERE p.status = 'promoted' AND pr.is_active AND NOT pr.is_deleted AND pr.deleted_at IS NULL
              AND (COALESCE(pr.primary_image_url, '') <> '' OR COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(pr.images) = 'array' THEN pr.images END), 0) > 0
                   OR EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = pr.id AND i.is_active))),
          'com_preco', count(DISTINCT p.product_id) FILTER (WHERE p.status = 'promoted' AND pr.is_active AND NOT pr.is_deleted AND pr.deleted_at IS NULL
              AND (COALESCE(pr.sale_price, 0) > 0 OR COALESCE(pr.cost_price, 0) > 0)),
          'publicavel', count(DISTINCT p.product_id) FILTER (WHERE p.status = 'promoted' AND pr.is_active AND NOT pr.is_deleted AND pr.deleted_at IS NULL
              AND (COALESCE(pr.primary_image_url, '') <> '' OR COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(pr.images) = 'array' THEN pr.images END), 0) > 0
                   OR EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = pr.id AND i.is_active))
              AND (COALESCE(pr.sale_price, 0) > 0 OR COALESCE(pr.cost_price, 0) > 0))
        ) INTO v_dir
        FROM public.produtos_padronizacao p LEFT JOIN public.products pr ON pr.id = p.product_id
       WHERE p.supplier_id = pg_temp.sup(v_cod);
      v_ok := v_dir.jsonb_build_object = v_m;
      PERFORM pg_temp.rpt(v_cod, '40.7 números batem com contagem direta', v_ok, 'direto: ' || v_dir.jsonb_build_object::text);

      -- 40.8 trava = estágio de maior perda (publicável não conta; sem perda => sem trava)
      SELECT COALESCE(max((e ->> 'perda')::int), 0) INTO v_max FROM jsonb_array_elements(v_f -> 'etapas') e WHERE e ->> 'chave' <> 'publicavel';
      v_trava := COALESCE((v_f -> 'trava' ->> 'perda')::int, 0);
      PERFORM pg_temp.rpt(v_cod, '40.8 trava é a maior perda', v_trava = v_max AND ((v_max = 0) = (v_f -> 'trava' = 'null'::jsonb OR v_f -> 'trava' IS NULL)),
        format('maior perda %s; trava %s', v_max, v_f -> 'trava'));
    EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro(v_cod, '40.5-40.8', SQLERRM); END;
  END LOOP;
END
$teste$;
\ir _fim.sql
ROLLBACK;
