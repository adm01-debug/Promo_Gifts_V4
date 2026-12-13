-- Cenário 35: F2.4 (migration 20261211020000) - backfill Ouro -> Prata.
-- O dado que só existe no Ouro (custo, peso, medidas, descrição, caixa, capacidade, NCM, cor da variante...) volta para a
-- Prata SEM sobrescrever valor existente, SEM apagar linha, SEM escrever no Ouro, com cópia célula a célula, e o desfazer
-- devolve a Prata exatamente ao que era (comparação linha a linha).
-- Roda em BEGIN ... ROLLBACK. Sem a migration: SKIP. Com ela, injete-a dentro da transação:
--   APLICAR=".../20261211020000_f24_backfill_ouro_para_prata.sql" tests/sql/esteira/run.sh <banco> 35_f24_backfill_ouro_para_prata.sql
-- (a injeção já roda o backfill uma vez; o teste começa desfazendo-o para medir o "antes" de verdade).
-- Saída (mesmo formato da bateria): STATUS|fornecedor|cenário|detalhe.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_forn text;  c text;
  v_r jsonb; v_u jsonb; v_n bigint; v_m bigint;
  v_trg_antes bigint; v_trg_depois bigint;
  v_pid uuid; v_pad uuid; v_ppv uuid;
  v_ouro_cost numeric; v_ouro_inner int; v_ppv_cor text;
BEGIN
  IF to_regprocedure('public.fn_f24_backfill_ouro_para_prata(uuid[])') IS NULL THEN
    PERFORM pg_temp.skip('F2.4', '35 backfill Ouro -> Prata', 'migration 20261211020000 não aplicada (use APLICAR=...)');
    RETURN;
  END IF;

  -- 35.0 estado de partida: devolve o que a injeção da migration já tenha preenchido
  v_u := public.fn_f24_desfaz_backfill();
  PERFORM pg_temp.rpt('F2.4', '35.0 desfazer o backfill injetado devolve tudo (nada pendente)',
    (v_u ->> 'nao_restauradas')::bigint = 0, v_u::text);

  CREATE TEMP TABLE s_pad AS SELECT * FROM public.produtos_padronizacao;
  CREATE TEMP TABLE s_ppv AS SELECT * FROM public.produtos_padronizacao_variantes;
  CREATE TEMP TABLE s_prod AS SELECT id, md5(p::text) h FROM public.products p;
  CREATE TEMP TABLE s_pv   AS SELECT id, md5(p::text) h FROM public.product_variants p;
  SELECT count(*) INTO v_trg_antes FROM pg_trigger
   WHERE tgrelid IN ('public.produtos_padronizacao'::regclass, 'public.produtos_padronizacao_variantes'::regclass)
     AND NOT tgisinternal AND tgenabled = 'O';

  -- expectativa independente (SQL simples, sem a função) de 4 campos-chave por fornecedor
  CREATE TEMP TABLE esp AS
  SELECT s.code, k.campo, count(*) AS n
    FROM public.produtos_padronizacao pp
    JOIN public.products p ON p.padronizacao_id = pp.id AND pp.product_id = p.id AND p.supplier_id = pp.supplier_id
    JOIN public.suppliers s ON s.id = pp.supplier_id
    CROSS JOIN LATERAL (VALUES
      ('cost_price',  COALESCE(pp.cost_price, 0) = 0 AND COALESCE(p.cost_price, 0) > 0),
      ('weight_g',    COALESCE(pp.weight_g, 0) = 0   AND COALESCE(p.weight_g, 0) > 0),
      ('height_cm',   COALESCE(pp.height_cm, 0) = 0  AND COALESCE(p.height_cm, 0) > 0),
      ('description', NULLIF(btrim(pp.description), '') IS NULL AND NULLIF(btrim(p.description), '') IS NOT NULL)
    ) k(campo, ok)
   WHERE k.ok GROUP BY 1, 2;

  -- 35.1 roda
  v_r := public.fn_f24_backfill_ouro_para_prata();
  PERFORM pg_temp.rpt('F2.4', '35.1 backfill preenche células da Prata', (v_r ->> 'celulas')::bigint > 0, 'células=' || (v_r ->> 'celulas'));

  -- 35.2 contagem por fornecedor e campo = expectativa independente
  FOR c IN SELECT DISTINCT code FROM esp ORDER BY 1 LOOP
    v_forn := pg_temp.nome_forn(c);
    PERFORM pg_temp.rpt(v_forn, '35.2 células de custo/peso/altura/descrição = contagem independente',
      NOT EXISTS (
        SELECT 1 FROM esp e
         WHERE e.code = c
           AND e.n IS DISTINCT FROM (
             SELECT count(*) FROM public._bkp_f24_backfill_prata_20261211 b
              JOIN public.suppliers s ON s.id = b.supplier_id
              WHERE b.lote = (v_r ->> 'lote')::uuid AND b.tabela = 'produtos_padronizacao' AND b.campo = e.campo AND s.code = c)),
      (SELECT string_agg(e.campo || '=' || e.n, ' ' ORDER BY e.campo) FROM esp e WHERE e.code = c));
  END LOOP;

  -- 35.3 nenhum valor existente alterado: toda célula que mudou está na cópia e estava vazia
  CREATE TEMP TABLE dif AS
  SELECT a.id, k.key FROM public.produtos_padronizacao a JOIN s_pad b USING (id), jsonb_each(to_jsonb(a)) k
   WHERE (to_jsonb(b) -> k.key) IS DISTINCT FROM k.value
  UNION ALL
  SELECT a.id, k.key FROM public.produtos_padronizacao_variantes a JOIN s_ppv b USING (id), jsonb_each(to_jsonb(a)) k
   WHERE (to_jsonb(b) -> k.key) IS DISTINCT FROM k.value;
  SELECT count(*) INTO v_n FROM dif d
   WHERE NOT EXISTS (SELECT 1 FROM public._bkp_f24_backfill_prata_20261211 x
                      WHERE x.lote = (v_r ->> 'lote')::uuid AND x.linha_id = d.id AND x.campo = d.key);
  SELECT count(*) INTO v_m FROM public._bkp_f24_backfill_prata_20261211 x
   WHERE x.lote = (v_r ->> 'lote')::uuid
     AND NOT (x.valor_antes IS NULL OR x.valor_antes = 'null'::jsonb OR x.valor_antes = '0'::jsonb
              OR x.valor_antes = '"00000000"'::jsonb
              OR (jsonb_typeof(x.valor_antes) = 'string' AND btrim(x.valor_antes #>> '{}') = ''));
  PERFORM pg_temp.rpt('F2.4', '35.3 0 valores existentes alterados (mudança fora da cópia / cópia com antes preenchido)',
    v_n = 0 AND v_m = 0, format('fora da cópia=%s; antes preenchido=%s; células mudadas=%s', v_n, v_m, (SELECT count(*) FROM dif)));
  PERFORM pg_temp.rpt('F2.4', '35.3b toda célula mudada tem linha na cópia (e vice-versa)',
    (SELECT count(*) FROM dif) = (v_r ->> 'celulas')::bigint, format('mudadas=%s cópia=%s', (SELECT count(*) FROM dif), v_r ->> 'celulas'));

  -- 35.4 nada apagado
  SELECT (SELECT count(*) FROM s_pad b WHERE NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao a WHERE a.id = b.id))
       + (SELECT count(*) FROM s_ppv b WHERE NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao_variantes a WHERE a.id = b.id)) INTO v_n;
  PERFORM pg_temp.rpt('F2.4', '35.4 0 linhas apagadas na Prata', v_n = 0, 'linhas que sumiram=' || v_n);

  -- 35.5 o Ouro não é escrito
  SELECT (SELECT count(*) FROM s_prod b JOIN public.products p USING (id) WHERE md5(p::text) <> b.h)
       + (SELECT count(*) FROM s_pv b JOIN public.product_variants p USING (id) WHERE md5(p::text) <> b.h) INTO v_n;
  PERFORM pg_temp.rpt('F2.4', '35.5 Ouro (products, product_variants) inalterado', v_n = 0, 'linhas do Ouro mudadas=' || v_n);

  -- 35.6 gatilhos religados
  SELECT count(*) INTO v_trg_depois FROM pg_trigger
   WHERE tgrelid IN ('public.produtos_padronizacao'::regclass, 'public.produtos_padronizacao_variantes'::regclass)
     AND NOT tgisinternal AND tgenabled = 'O';
  PERFORM pg_temp.rpt('F2.4', '35.6 gatilhos das duas tabelas religados', v_trg_antes = v_trg_depois, format('%s -> %s', v_trg_antes, v_trg_depois));

  -- 35.7 idempotência
  v_u := public.fn_f24_backfill_ouro_para_prata();
  PERFORM pg_temp.rpt('F2.4', '35.7 segunda passada não copia nada', (v_u ->> 'celulas')::bigint = 0, 'células=' || (v_u ->> 'celulas'));

  -- 35.8 desfazer devolve a Prata exatamente ao que era
  v_u := public.fn_f24_desfaz_backfill();
  SELECT (SELECT count(*) FROM s_pad b JOIN public.produtos_padronizacao a USING (id) WHERE a::text <> b::text)
       + (SELECT count(*) FROM s_ppv b JOIN public.produtos_padronizacao_variantes a USING (id) WHERE a::text <> b::text) INTO v_n;
  PERFORM pg_temp.rpt('F2.4', '35.8 desfazer restaura cada linha igual ao estado inicial (texto da linha inteira)',
    v_n = 0 AND (v_u ->> 'nao_restauradas')::bigint = 0 AND (v_u ->> 'restauradas')::bigint = (v_r ->> 'celulas')::bigint,
    format('linhas diferentes=%s; %s', v_n, v_u));
  SELECT count(*) INTO v_m FROM public._bkp_f24_backfill_prata_20261211 WHERE desfeito_em IS NULL;
  PERFORM pg_temp.rpt('F2.4', '35.8b a cópia fica (nada apagado), toda marcada como desfeita',
    v_m = 0 AND (SELECT count(*) FROM public._bkp_f24_backfill_prata_20261211) >= (v_r ->> 'celulas')::bigint, 'pendentes=' || v_m);

  -- 35.9 casos de borda em linhas reais da Spot (gatilhos do XBZ não entram): custo 0 conta como vazio; zero de caixa interna
  --      e cor diferente NÃO são tocados; texto só com espaços conta como vazio
  SELECT p.id, pp.id, p.cost_price, p.box_inner_quantity INTO v_pid, v_pad, v_ouro_cost, v_ouro_inner
    FROM public.products p JOIN public.produtos_padronizacao pp ON pp.id = p.padronizacao_id AND pp.product_id = p.id
   WHERE p.supplier_id = pg_temp.sup('STRICKER') AND p.cost_price > 0 AND COALESCE(p.box_inner_quantity, 0) > 0
     AND NULLIF(btrim(p.description), '') IS NOT NULL
   ORDER BY p.supplier_reference LIMIT 1;
  IF v_pid IS NULL THEN
    PERFORM pg_temp.skip('Spot', '35.9 casos de borda', 'sem produto Spot com custo, caixa interna e descrição no Ouro');
  ELSE
    UPDATE public.produtos_padronizacao SET cost_price = 0, box_inner_quantity = 0, description = '   ' WHERE id = v_pad;
    v_u := public.fn_f24_backfill_ouro_para_prata(ARRAY[v_pid]);
    PERFORM pg_temp.rpt('Spot', '35.9a custo 0 e descrição em branco na Prata são preenchidos pelo Ouro',
      (SELECT cost_price = v_ouro_cost AND NULLIF(btrim(description), '') IS NOT NULL FROM public.produtos_padronizacao WHERE id = v_pad),
      v_u::text);
    PERFORM pg_temp.rpt('Spot', '35.9b caixa interna 0 na Prata (valor existente) não é sobrescrita',
      (SELECT box_inner_quantity = 0 FROM public.produtos_padronizacao WHERE id = v_pad), 'ouro=' || v_ouro_inner);
    PERFORM public.fn_f24_desfaz_backfill((v_u ->> 'lote')::uuid);
  END IF;

  SELECT v.id, v.color_name INTO v_ppv, v_ppv_cor
    FROM public.produtos_padronizacao_variantes v
    JOIN public.produtos_padronizacao pp ON pp.id = v.pad_id
    JOIN public.product_variants pv ON pv.id = v.variant_id AND pv.product_id = pp.product_id
   WHERE v.supplier_id = pg_temp.sup('STRICKER') AND NULLIF(btrim(pv.color_name), '') IS NOT NULL AND pv.color_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao_variantes o WHERE o.variant_id = v.variant_id AND o.id <> v.id)
   ORDER BY v.variant_reference LIMIT 1;
  IF v_ppv IS NULL THEN
    PERFORM pg_temp.skip('Spot', '35.10 cor diferente da variante não é completada', 'sem variante Spot com cor no Ouro');
  ELSE
    UPDATE public.produtos_padronizacao_variantes SET color_name = 'ZZ cor de teste', color_id = NULL, color_hex = NULL, color_code = NULL
     WHERE id = v_ppv;
    SELECT pp.product_id INTO v_pid FROM public.produtos_padronizacao_variantes v
      JOIN public.produtos_padronizacao pp ON pp.id = v.pad_id WHERE v.id = v_ppv;
    v_u := public.fn_f24_backfill_ouro_para_prata(ARRAY[v_pid]);   -- fora de subconsulta: ALTER TABLE não roda com a tabela aberta na mesma consulta
    PERFORM pg_temp.rpt('Spot', '35.10 variante com cor DIFERENTE do Ouro: nome, código, hex e id da Prata ficam como estão',
      (SELECT color_name = 'ZZ cor de teste' AND color_id IS NULL AND color_hex IS NULL AND color_code IS NULL
         FROM public.produtos_padronizacao_variantes WHERE id = v_ppv), v_u::text);
    PERFORM public.fn_f24_desfaz_backfill((v_u ->> 'lote')::uuid);
  END IF;

  -- 35.11 ACL: nem anon nem authenticated executam as funções novas; a cópia não é legível por eles
  PERFORM pg_temp.rpt('F2.4', '35.11 EXECUTE fechado para anon/authenticated nas 2 funções; cópia sem acesso do app',
    NOT has_function_privilege('anon', 'public.fn_f24_backfill_ouro_para_prata(uuid[])', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.fn_f24_backfill_ouro_para_prata(uuid[])', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.fn_f24_desfaz_backfill(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.fn_f24_desfaz_backfill(uuid)', 'EXECUTE')
    AND NOT has_table_privilege('anon', 'public._bkp_f24_backfill_prata_20261211', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public._bkp_f24_backfill_prata_20261211', 'SELECT'), '');
EXCEPTION WHEN OTHERS THEN
  PERFORM pg_temp.erro('F2.4', '35 backfill Ouro -> Prata', SQLERRM);
END
$teste$;
\ir _fim.sql
ROLLBACK;
