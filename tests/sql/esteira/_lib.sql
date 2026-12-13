-- _lib.sql: funções de apoio dos testes da esteira Bronze -> Prata -> Ouro.
-- Incluído por "\ir _lib.sql" DENTRO da transação de cada teste (BEGIN ... ROLLBACK).
-- Tudo vive em pg_temp: nada fica no banco, nem se o ROLLBACK for esquecido.
SET LOCAL client_min_messages = warning;
SET LOCAL statement_timeout = '600s';

CREATE TEMP TABLE _res (
  n          serial,
  fornecedor text NOT NULL,
  cenario    text NOT NULL,
  status     text NOT NULL CHECK (status IN ('PASS','FAIL','SKIP')),
  detalhe    text
);

-- Linhas brutas do produto de teste (o que a carga do fornecedor mandou), para reenviar.
CREATE TEMP TABLE _fam (
  code  text NOT NULL,
  tag   text NOT NULL,
  ref   text NOT NULL,
  raw   jsonb NOT NULL,
  stock jsonb,
  PRIMARY KEY (code, tag, ref)
);

CREATE FUNCTION pg_temp.rpt(p_forn text, p_cen text, p_ok boolean, p_det text DEFAULT '')
RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe)
  VALUES (p_forn, p_cen, CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, COALESCE(p_det, ''));
$$;

CREATE FUNCTION pg_temp.skip(p_forn text, p_cen text, p_motivo text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES (p_forn, p_cen, 'SKIP', p_motivo);
$$;

-- Erro inesperado dentro de um cenário vira FAIL (nunca "ok" por engano).
CREATE FUNCTION pg_temp.erro(p_forn text, p_cen text, p_msg text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES (p_forn, p_cen, 'FAIL', 'erro inesperado: ' || p_msg);
$$;

CREATE FUNCTION pg_temp.sup(p_code text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.suppliers WHERE code = p_code;
$$;

CREATE FUNCTION pg_temp.fornecedores() RETURNS text[] LANGUAGE sql AS $$
  SELECT ARRAY['XBZ','STRICKER','ASIA','SOMARCAS'];
$$;

CREATE FUNCTION pg_temp.nome_forn(p_code text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE p_code WHEN 'STRICKER' THEN 'Spot' WHEN 'SOMARCAS' THEN 'Só Marcas' WHEN 'ASIA' THEN 'Asia' ELSE p_code END;
$$;

-- Chaves do JSON bruto de cada fornecedor.
CREATE FUNCTION pg_temp.k_nome(p_code text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE p_code WHEN 'XBZ' THEN 'Nome' WHEN 'STRICKER' THEN 'Name' WHEN 'ASIA' THEN 'nome' WHEN 'SOMARCAS' THEN 'titulo' END;
$$;
CREATE FUNCTION pg_temp.k_desc(p_code text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE p_code WHEN 'XBZ' THEN 'Descricao' WHEN 'STRICKER' THEN 'Description' WHEN 'ASIA' THEN 'descricao' WHEN 'SOMARCAS' THEN 'descricao' END;
$$;
CREATE FUNCTION pg_temp.k_preco(p_code text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE p_code WHEN 'XBZ' THEN 'PrecoVenda' WHEN 'STRICKER' THEN 'Price1' WHEN 'ASIA' THEN 'preco' WHEN 'SOMARCAS' THEN 'preco_sem_gravacao_sem_impostos' END;
$$;

-- Abre um lote de importação (a carga externa abre um por execução).
CREATE FUNCTION pg_temp.lote(p_code text, p_nota text DEFAULT 'teste da esteira') RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.supplier_import_batches(supplier_id, status, notes)
  VALUES (pg_temp.sup(p_code), 'running', p_nota) RETURNING id;
$$;

-- Escolhe, no Ouro, um produto saudável do fornecedor para servir de molde (determinístico).
--  * XBZ, Spot, Só Marcas: a referência do produto pai.
--  * Asia: a referência da linha bruta da API oficial (uma linha por pai, com a lista "variacoes").
-- Pode ser forçado com: SET LOCAL esteira.molde_<CODE> = '<referência>'.
CREATE FUNCTION pg_temp.molde(p_code text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text; v_forcado text;
BEGIN
  v_forcado := current_setting('esteira.molde_' || p_code, true);
  IF v_forcado IS NOT NULL AND v_forcado <> '' THEN RETURN v_forcado; END IF;
  IF p_code = 'ASIA' THEN
    SELECT r.supplier_reference INTO v
    FROM public.supplier_products_raw r JOIN public.products p ON p.id = r.product_id
    WHERE r.supplier_id = pg_temp.sup('ASIA') AND r.source_channel = 'api_oficial'
      AND r.raw_data ? 'variacoes' AND jsonb_array_length(r.raw_data -> 'variacoes') >= 1
      AND r.supplier_reference ~ '^[A-Za-z0-9]{4,}$'
      AND p.is_active AND p.cost_price > 0 AND p.primary_image_url IS NOT NULL
      AND p.category_id <> 'c0000000-0000-0000-0000-000000000000'
    ORDER BY jsonb_array_length(r.raw_data -> 'variacoes') >= 2 DESC, r.supplier_reference LIMIT 1;
    RETURN v;
  END IF;
  SELECT p.supplier_reference INTO v
  FROM public.products p
  WHERE p.supplier_id = pg_temp.sup(p_code)
    AND p.is_active AND p.cost_price > 0 AND p.primary_image_url IS NOT NULL
    AND p.category_id <> 'c0000000-0000-0000-0000-000000000000'
    AND length(p.supplier_reference) >= 5
    AND p.supplier_reference ~ '^[A-Za-z0-9][A-Za-z0-9-]*$'
    AND (SELECT count(*) FROM public.supplier_products_raw r WHERE r.product_id = p.id) BETWEEN 1 AND 6
    AND NOT EXISTS (SELECT 1 FROM public.supplier_products_raw r      -- o código do pai tem de aparecer em toda referência da família
                    WHERE r.product_id = p.id AND (r.raw_data = '{}'::jsonb
                          OR position(p.supplier_reference IN r.supplier_reference) = 0
                          OR r.raw_data ->> pg_temp.k_nome(p_code) IS NULL))
  ORDER BY p.supplier_reference
  LIMIT 1;
  RETURN v;
END $$;

-- Troca o código do pai por outro nos textos do JSON (chaves e valores), sem mexer em URLs.
CREATE FUNCTION pg_temp.troca(p_j jsonb, p_de text, p_para text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
  CASE jsonb_typeof(p_j)
    WHEN 'string' THEN
      IF (p_j #>> '{}') ~ '^https?://' THEN RETURN p_j; END IF;
      RETURN to_jsonb(replace(p_j #>> '{}', p_de, p_para));
    WHEN 'array' THEN
      SELECT COALESCE(jsonb_agg(pg_temp.troca(e.v, p_de, p_para) ORDER BY e.n), '[]'::jsonb) INTO r
      FROM jsonb_array_elements(p_j) WITH ORDINALITY e(v, n);
      RETURN r;
    WHEN 'object' THEN
      SELECT COALESCE(jsonb_object_agg(replace(e.key, p_de, p_para), pg_temp.troca(e.value, p_de, p_para)), '{}'::jsonb) INTO r
      FROM jsonb_each(p_j) e;
      RETURN r;
    ELSE RETURN p_j;
  END CASE;
END $$;

-- Envia uma linha bruta pelo caminho REAL de ingestão de cada fornecedor.
-- Devolve o id da linha bruta (NULL se o gatilho descartou a gravação).
CREATE FUNCTION pg_temp.enviar(p_code text, p_ref text, p_raw jsonb, p_stock jsonb, p_lote uuid) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE v_sid uuid := pg_temp.sup(p_code); v_id uuid;
BEGIN
  IF p_code = 'ASIA' THEN
    -- a Asia entra pela função da API oficial: uma linha por produto pai, abre o próprio lote
    PERFORM public.fn_ingest_asia_api_batch(jsonb_build_array(p_raw));
    SELECT id INTO v_id FROM public.supplier_products_raw WHERE supplier_id = v_sid AND supplier_reference = p_ref
       AND import_batch_id IS NOT NULL ORDER BY updated_at DESC LIMIT 1;
    RETURN v_id;
  END IF;
  v_id := public.insert_supplier_product_raw(v_sid, p_ref, p_raw, p_lote);
  IF p_stock IS NOT NULL THEN
    PERFORM public.upsert_supplier_stock_raw(v_sid, p_ref, p_stock, p_lote);
  END IF;
  RETURN v_id;
END $$;

-- Cria um produto NOVO no Bronze copiando a família do molde (outro código de pai e outro nome),
-- pelo caminho real de ingestão, e volta o "visto em" para 2 dias atrás (carga de anteontem),
-- para dar para medir avanço. Devolve a referência do produto pai que a esteira vai criar no Ouro.
CREATE FUNCTION pg_temp.clonar(p_code text, p_tag text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  v_sid uuid := pg_temp.sup(p_code);
  v_molde text := pg_temp.molde(p_code);
  v_pai text := 'ZZE' || p_tag || upper(left(p_code, 3)) || '1';
  v_lote uuid := pg_temp.lote(p_code, 'clone ' || p_tag);
  r record; v_raw jsonb; v_ref text; v_stock jsonb; v_primeiro text; v_raw1 jsonb;
BEGIN
  IF v_molde IS NULL THEN RAISE EXCEPTION 'sem molde saudável para %', p_code; END IF;
  FOR r IN
    SELECT spr.* FROM public.supplier_products_raw spr
    WHERE spr.supplier_id = v_sid
      AND CASE WHEN p_code = 'ASIA' THEN spr.supplier_reference = v_molde
               ELSE spr.product_id = (SELECT id FROM public.products WHERE supplier_id = v_sid AND supplier_reference = v_molde) END
    ORDER BY spr.supplier_reference
  LOOP
    v_ref := replace(r.supplier_reference, v_molde, v_pai);
    IF v_ref = r.supplier_reference OR EXISTS (SELECT 1 FROM public.supplier_products_raw x
                                                WHERE x.supplier_id = v_sid AND x.supplier_reference = v_ref) THEN
      RAISE EXCEPTION 'clone colidiria com linha real: % -> %', r.supplier_reference, v_ref;  -- nunca sobrescrever dado real
    END IF;
    v_raw := pg_temp.troca(r.raw_data, v_molde, v_pai);
    IF v_raw ? pg_temp.k_nome(p_code) THEN
      v_raw := jsonb_set(v_raw, ARRAY[pg_temp.k_nome(p_code)],
                         to_jsonb((r.raw_data ->> pg_temp.k_nome(p_code)) || ' ZZESTEIRA ' || p_tag), true);
    END IF;
    v_stock := CASE WHEN r.stock_data IS NULL THEN NULL ELSE pg_temp.troca(r.stock_data, v_molde, v_pai) END;
    PERFORM pg_temp.enviar(p_code, v_ref, v_raw, v_stock, v_lote);
    INSERT INTO _fam(code, tag, ref, raw, stock) VALUES (p_code, p_tag, v_ref, v_raw, v_stock);
    IF v_primeiro IS NULL THEN v_primeiro := v_ref; v_raw1 := v_raw; END IF;
  END LOOP;
  -- "carga de anteontem": só estas linhas, sem disparar gatilhos
  PERFORM set_config('session_replication_role', 'replica', true);
  UPDATE public.supplier_products_raw
     SET imported_at = now() - interval '2 days', created_at = now() - interval '2 days',
         updated_at = now() - interval '2 days'
   WHERE supplier_id = v_sid AND supplier_reference IN (SELECT ref FROM _fam WHERE code = p_code AND tag = p_tag);
  PERFORM set_config('session_replication_role', 'origin', true);
  RETURN public.fn_derive_parent_ref(v_sid, v_primeiro, v_raw1);
END $$;

-- Reenvia a família do jeito que ela está em _fam, ou com um ajuste (jsonb) por cima de cada linha.
-- Devolve quantas linhas voltaram com id (NULL = o gatilho descartou a gravação).
CREATE FUNCTION pg_temp.reenviar(p_code text, p_tag text, p_ajuste jsonb DEFAULT '{}', p_ajuste_stock jsonb DEFAULT NULL)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE r record; v_lote uuid := pg_temp.lote(p_code, 'reenvio ' || p_tag); v_id uuid; v_ok int := 0; v_raw jsonb; v_st jsonb;
BEGIN
  FOR r IN SELECT * FROM _fam WHERE code = p_code AND tag = p_tag ORDER BY ref LOOP
    v_raw := r.raw || p_ajuste;
    v_st := CASE WHEN r.stock IS NULL THEN NULL ELSE r.stock || COALESCE(p_ajuste_stock, '{}'::jsonb) END;
    v_id := pg_temp.enviar(p_code, r.ref, v_raw, v_st, v_lote);
    IF v_id IS NOT NULL THEN v_ok := v_ok + 1; END IF;
    UPDATE _fam SET raw = v_raw, stock = v_st WHERE code = p_code AND tag = p_tag AND ref = r.ref;
  END LOOP;
  RETURN v_ok;
END $$;

-- Roda a esteira do fornecedor como o cron medallion-promote-tick roda (Bronze -> Prata -> Ouro).
CREATE FUNCTION pg_temp.esteira(p_code text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_sid uuid := pg_temp.sup(p_code); v_std jsonb; v_prom jsonb;
BEGIN
  v_std  := public.fn_standardize_supplier(v_sid, NULL);
  v_prom := public.fn_promote_supplier(v_sid, NULL);
  RETURN jsonb_build_object('std', v_std, 'prom', v_prom);
END $$;

-- Os cron jobs rodam cada um na sua transação; aqui tudo roda numa só, e a esteira deixa marcas na sessão
-- (app.write_source = 'pipeline', app.bulk_import_mode = 'true'). Isto volta ao estado de uma transação nova.
CREATE FUNCTION pg_temp.nova_transacao() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('app.write_source', '', true);
  PERFORM set_config('app.bulk_import_mode', '', true);
  PERFORM set_config('app.deactivation_approved', '', true);
  PERFORM set_config('request.jwt.claims', '', true);   -- sem pessoa logada (auth.uid() = NULL)
END $$;

-- Simula a sessão de uma pessoa logada (a tela do admin chega ao banco com auth.uid() preenchido).
CREATE FUNCTION pg_temp.como_usuario(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
END $$;

CREATE FUNCTION pg_temp.prod(p_code text, p_pai text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.products WHERE supplier_id = pg_temp.sup(p_code) AND supplier_reference = p_pai;
$$;

-- Resumo curto de erros de uma rodada da esteira (para o detalhe de FAIL).
CREATE FUNCTION pg_temp.erros_esteira(p_r jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(NULLIF(concat_ws(' / ',
    NULLIF((p_r->'std'->'amostra_erros')::text, '[]'),
    NULLIF((p_r->'prom'->'amostra_erros')::text, '[]')), ''), 'sem erros');
$$;

-- Soma de estoque das variantes ativas no Ouro.
CREATE FUNCTION pg_temp.estoque_ouro(p_pid uuid) RETURNS bigint LANGUAGE sql AS $$
  SELECT COALESCE(sum(stock_quantity), 0) FROM public.product_variants WHERE product_id = p_pid;
$$;

-- Retrato do Ouro de um produto, sem os carimbos de hora (para comparar "antes x depois").
CREATE FUNCTION pg_temp.retrato(p_pid uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'produto', (SELECT jsonb_object_agg(e.k, e.v) FROM jsonb_each(to_jsonb(p)) e(k, v)
                WHERE e.k !~ '(_at|_date)$' AND e.k NOT IN ('last_sync_supplier_id')),
    'variantes', COALESCE((SELECT jsonb_agg((SELECT jsonb_object_agg(e.k, e.v) FROM jsonb_each(to_jsonb(pv)) e(k, v)
                                              WHERE e.k !~ '(_at|_date)$') ORDER BY pv.sku)
                           FROM public.product_variants pv WHERE pv.product_id = p.id), '[]'::jsonb),
    'fontes', COALESCE((SELECT jsonb_agg((SELECT jsonb_object_agg(e.k, e.v) FROM jsonb_each(to_jsonb(s)) e(k, v)
                                          WHERE e.k !~ '(_at|_date)$' AND e.k <> 'id') ORDER BY s.supplier_sku)
                        FROM public.variant_supplier_sources s
                        JOIN public.product_variants pv ON pv.id = s.variant_id WHERE pv.product_id = p.id), '[]'::jsonb),
    'categorias', COALESCE((SELECT jsonb_agg(jsonb_build_array(a.category_id, a.is_primary) ORDER BY a.category_id)
                            FROM public.product_category_assignments a WHERE a.product_id = p.id), '[]'::jsonb))
  FROM public.products p WHERE p.id = p_pid;
$$;

-- Quais partes do retrato diferem (para o detalhe de FAIL).
CREATE FUNCTION pg_temp.difere(p_a jsonb, p_b jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(DISTINCT concat_ws('.', t, k), ','), '')
  FROM (
    SELECT 'produto' t, e.k FROM jsonb_each(p_a->'produto') e(k, v) WHERE (p_b->'produto'->e.k) IS DISTINCT FROM e.v
    UNION ALL SELECT 'variantes', 'n' WHERE (p_a->'variantes') IS DISTINCT FROM (p_b->'variantes')
    UNION ALL SELECT 'fontes', 'n' WHERE (p_a->'fontes') IS DISTINCT FROM (p_b->'fontes')
    UNION ALL SELECT 'categorias', 'n' WHERE (p_a->'categorias') IS DISTINCT FROM (p_b->'categorias')
  ) x(t, k);
$$;

-- O que as PRs ainda não aplicadas trazem (para marcar SKIP em vez de FAIL):
CREATE FUNCTION pg_temp.tem_bloqueio_delete_products() RETURNS boolean LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM pg_trigger t
                 WHERE t.tgrelid = 'public.products'::regclass AND NOT t.tgisinternal
                   AND (t.tgtype & 2) <> 0 AND (t.tgtype & 8) <> 0);   -- BEFORE ... DELETE
$$;
CREATE FUNCTION pg_temp.tem_aprovacao_humana() RETURNS boolean LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM pg_trigger t
                 WHERE t.tgrelid = 'public.product_deactivation_requests'::regclass
                   AND NOT t.tgisinternal AND t.tgname = 'trg_pdr_exige_aprovador_humano');
$$;
