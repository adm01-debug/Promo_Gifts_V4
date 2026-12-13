-- Migration: 20261211020000_f24_backfill_ouro_para_prata
-- Etapa F2.4 do plano BSG (doc 19, linha F2.4; doc 17, arquitetura Bronze -> Prata -> Ouro).
-- Rollback: supabase/rollbacks/20261211020000_rollback.sql
--
-- CAUSA. A Prata (produtos_padronizacao e produtos_padronizacao_variantes) deveria ser a fonte do Ouro (products e
-- product_variants), mas parte do dado do cadastro só existe no Ouro: foi gravada ali por rotinas que não passam pela
-- Prata (site, extratores, ajuste humano). Se a Prata for reprocessada ou promovida de novo, esse dado não volta.
-- Medido em cópia (restore_bsg1312c, ver o corpo da PR) com a regra abaixo: Asia custo em 913 de 931 Pratas, peso em
-- 410, descrição em 424; XBZ altura em 896, largura em 743, peso em 276 etc.
--
-- O QUE FAZ. Copia, do Ouro para a Prata, só o campo que está VAZIO na Prata e preenchido no Ouro:
--   * produtos_padronizacao  <- products           (par 1:1 por products.padronizacao_id = pad.id = pad.product_id)
--   * produtos_padronizacao_variantes <- product_variants (por variant_id; variante repetida em 2 linhas da Prata é pulada)
-- Vazio na Prata = NULL, texto em branco, e zero nos campos que a promoção já trata zero como "sem valor"
-- (fn_promote_padronizacao usa NULLIF(...,0)): custo, peso, altura, largura, comprimento, capacidade; NCM '00000000'.
-- Preenchido no Ouro = não nulo, texto não em branco, número > 0 (NCM diferente de '00000000'; dimensions_display com
-- algum dígito de 1 a 9: "0,0 x 0,0 x 0,0 cm" é lixo e não sobe).
--
-- CAMPOS COPIADOS (todos os que a promoção Prata -> Ouro carrega e que são cadastro do fornecedor, não derivado):
--   produtos_padronizacao: description, short_description, cost_price, weight_g, height_cm, width_cm, length_cm,
--     capacity_ml, capacities, dimensions_display, combined_sizes, ncm_code, box_length_cm, box_width_cm, box_height_cm,
--     box_weight_kg, box_volume_cm3, box_quantity, box_inner_quantity, ipi_rate, brand, packing_type, repacking_type,
--     engraving_type, box_image.
--   produtos_padronizacao_variantes: capacity_ml; cor (color_name, color_code, color_hex, color_id, color_origem).
--     Cor: se a Prata não tem nome nem id de cor, recebe o conjunto do Ouro; se tem o MESMO nome de cor do Ouro, recebe só
--     o que falta (código, hex, id). Cor diferente nunca é completada. color_origem = 'regra' quando a regra de hoje
--     (fn_match_canonical_color) dá o mesmo id, senão 'legado' (mesma convenção da 20261209180000).
--
-- CAMPOS QUE NÃO SOBEM, de propósito (medidos, e a razão):
--   * cache/derivado do Ouro, não é dado do fornecedor: stock_quantity, is_stockout, is_new, colors, has_colors,
--     images, primary_image_url (Ouro guarda a URL do CDN próprio), suggested_price, min_quantity (derivado da categoria),
--     materials, tags, product_type (default 'product' e 'kit' calculado), origin_country (default 'China'),
--     catalog_schema, is_textil, has_sizes, allows_personalization, is_online_exclusive, supplier_type/subtype
--     (derivados por gatilho do Ouro), is_active.
--   * campos 1.1 e 1.3 do plano Medallion (outra sessão, PRs #5327 e #5326): diameter_cm, circumference_cm, pvc_free,
--     is_seasonal, colunas de estoque da Prata; na variante: janelas next_quantity/next_date, custos por faixa, thumbnail,
--     imagens, vídeos, sale_multiplier e estoque.
--   * valor que a Prata JÁ tem e difere do Ouro (ex.: Só Marcas peso em 247, XBZ cor em 2.424): nunca é tocado.
--
-- GARANTIAS.
--   * Nunca apaga, nunca sobrescreve valor existente: o UPDATE só entra se a célula da Prata ainda for igual ao que foi
--     lido (guarda "antes"), e a contagem de linhas atualizadas tem de bater com a de células escolhidas (senão
--     RAISE EXCEPTION e tudo desfaz). O Ouro não é escrito.
--   * Antes/depois de CADA célula vão para public._bkp_f24_backfill_prata_20261211 (append-only: o desfazer só marca
--     desfeito_em, não apaga linha). O rollback (fn_f24_desfaz_backfill) devolve exatamente o valor de antes, só onde a
--     célula ainda vale o "depois".
--   * app.write_source = 'migration' e app.f23_nao_reabrir = 'on' durante a escrita (restaurados no fim): a F2.3 (20261211030000)
--     reabre a Prata promovida quando muda campo que o Ouro consome; o backfill não pode disparar isso em massa, em qualquer ordem de aplicação.
--   * A Prata não tem locked_fields (a trava é do Ouro e não é escrita aqui). Valor de campo travado no Ouro sobe como
--     qualquer outro: é o dado que a Prata não tem.
--   * Os gatilhos de usuário das duas tabelas ficam desligados só durante a escrita (os que estavam ligados voltam ao
--     fim, na mesma transação): sem isso trg_xbz_enrich_from_site, trg_sync_dimensions_display, fn_padvar_sync e
--     set_updated_at alterariam OUTROS campos da mesma linha (a regra "0 valor existente alterado" não se sustentaria) e
--     o updated_at mudaria. Mesma técnica da 20261209140000.
--   * Não redefine nenhuma função existente. Cria 2 funções novas (fn_f24_backfill_ouro_para_prata e
--     fn_f24_desfaz_backfill), SECURITY INVOKER, com search_path fixo e EXECUTE revogado de PUBLIC/anon/authenticated.
--   * Idempotente: depois do primeiro passe não há mais célula vazia com valor no Ouro, então rodar de novo copia 0.
--
-- NÃO FAZ: não altera as 18 funções que leem Bronze direto (outra etapa), não reescreve promoção/padronização.

SET LOCAL lock_timeout = '60s';
SET LOCAL statement_timeout = '600s';

-- ── 1. cópia de segurança, célula a célula ──────────────────────────────────
-- soft-delete-exempt: antes/depois de cada célula copiada, só para o rollback (append-only, sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_f24_backfill_prata_20261211 (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lote          uuid        NOT NULL,
  tabela        text        NOT NULL CHECK (tabela IN ('produtos_padronizacao', 'produtos_padronizacao_variantes')),
  linha_id      uuid        NOT NULL,
  campo         text        NOT NULL,
  supplier_id   uuid,
  origem_id     uuid,
  valor_antes   jsonb,
  valor_depois  jsonb       NOT NULL,
  saved_at      timestamptz NOT NULL DEFAULT now(),
  desfeito_em   timestamptz
);
CREATE INDEX IF NOT EXISTS idx_bkp_f24_backfill_ativos
  ON public._bkp_f24_backfill_prata_20261211 (tabela, campo, linha_id) WHERE desfeito_em IS NULL;
ALTER TABLE public._bkp_f24_backfill_prata_20261211 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_f24_backfill_prata_20261211 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_f24_backfill_prata_20261211 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_f24_backfill_prata_20261211 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_f24_backfill_prata_20261211 TO service_role;
  END IF;
END $$;
COMMENT ON TABLE public._bkp_f24_backfill_prata_20261211 IS
  'F2.4 (20261211020000): valor de antes e de depois de cada célula da Prata preenchida a partir do Ouro (rollback exato). desfeito_em marca o que o fn_f24_desfaz_backfill já devolveu. Nada é apagado. Sem acesso pelo app.';

-- ── 2. backfill Ouro -> Prata ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_f24_backfill_ouro_para_prata(p_produtos uuid[] DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ws_antes text := current_setting('app.write_source', true);
  v_f23_antes text := current_setting('app.f23_nao_reabrir', true);
  v_lote     uuid := gen_random_uuid();
  v_trg_pad  text[];
  v_trg_ppv  text[];
  v_t        text;
  r          record;
  v_esperado bigint;
  v_n        bigint;
  v_total    bigint := 0;
  v_resumo   jsonb;
BEGIN
  PERFORM set_config('lock_timeout', '60s', true);
  PERFORM set_config('app.write_source', 'migration', true);
  -- F2.3 (20261211030000): o gatilho que reabre a Prata 'promoted' quando muda campo que o Ouro consome não pode disparar
  -- promoção em massa por causa deste backfill (vale também se a F2.3 for aplicada antes desta migration)
  PERFORM set_config('app.f23_nao_reabrir', 'on', true);

  -- gatilhos de usuário que estavam ligados: desligam durante a escrita e voltam no fim (ALTER TABLE trava a escrita
  -- concorrente nas duas tabelas até o fim da transação, então a leitura abaixo e o UPDATE enxergam o mesmo estado)
  SELECT array_agg(tgname::text) INTO v_trg_pad FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  SELECT array_agg(tgname::text) INTO v_trg_ppv FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao_variantes'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER USER;
  ALTER TABLE public.produtos_padronizacao_variantes DISABLE TRIGGER USER;

  DROP TABLE IF EXISTS pg_temp._f24_alvo;
  CREATE TEMP TABLE _f24_alvo (
    tabela text NOT NULL, linha_id uuid NOT NULL, campo text NOT NULL,
    supplier_id uuid, origem_id uuid, antes jsonb, depois jsonb NOT NULL,
    PRIMARY KEY (tabela, linha_id, campo)
  );

  -- 2.1 produtos_padronizacao <- products
  INSERT INTO _f24_alvo (tabela, linha_id, campo, supplier_id, origem_id, antes, depois)
  SELECT 'produtos_padronizacao', pp.id, c.campo, pp.supplier_id, p.id, j.pj -> c.campo, j.oj -> c.campo
    FROM public.produtos_padronizacao pp
    JOIN public.products p ON p.padronizacao_id = pp.id AND pp.product_id = p.id AND p.supplier_id = pp.supplier_id
   CROSS JOIN LATERAL (SELECT to_jsonb(pp) AS pj, to_jsonb(p) AS oj) j
    JOIN (VALUES
      ('description', 'txt'), ('short_description', 'txt'), ('brand', 'txt'), ('packing_type', 'txt'),
      ('repacking_type', 'txt'), ('capacities', 'txt'), ('engraving_type', 'txt'), ('combined_sizes', 'txt'),
      ('box_image', 'txt'), ('dimensions_display', 'dims'), ('ncm_code', 'ncm'),
      ('cost_price', 'num0'), ('weight_g', 'num0'), ('height_cm', 'num0'), ('width_cm', 'num0'),
      ('length_cm', 'num0'), ('capacity_ml', 'num0'),
      ('box_length_cm', 'num'), ('box_width_cm', 'num'), ('box_height_cm', 'num'), ('box_weight_kg', 'num'),
      ('box_volume_cm3', 'num'), ('box_quantity', 'num'), ('box_inner_quantity', 'num'), ('ipi_rate', 'num')
    ) AS c(campo, kind) ON (
      CASE c.kind
        WHEN 'txt'  THEN NULLIF(btrim(j.pj ->> c.campo), '') IS NULL AND NULLIF(btrim(j.oj ->> c.campo), '') IS NOT NULL
        WHEN 'dims' THEN NULLIF(btrim(j.pj ->> c.campo), '') IS NULL AND (j.oj ->> c.campo) ~ '[1-9]'
        WHEN 'ncm'  THEN COALESCE(NULLIF(btrim(j.pj ->> c.campo), ''), '00000000') = '00000000'
                         AND COALESCE(NULLIF(btrim(j.oj ->> c.campo), ''), '00000000') <> '00000000'
        WHEN 'num0' THEN COALESCE((j.pj ->> c.campo)::numeric, 0) = 0 AND COALESCE((j.oj ->> c.campo)::numeric, 0) > 0
        WHEN 'num'  THEN (j.pj ->> c.campo) IS NULL AND COALESCE((j.oj ->> c.campo)::numeric, 0) > 0
      END)
   WHERE p_produtos IS NULL OR pp.product_id = ANY (p_produtos);

  -- 2.2 produtos_padronizacao_variantes <- product_variants
  INSERT INTO _f24_alvo (tabela, linha_id, campo, supplier_id, origem_id, antes, depois)
  SELECT 'produtos_padronizacao_variantes', v.id, x.campo, v.supplier_id, pv.id, to_jsonb(v) -> x.campo, x.depois
    FROM public.produtos_padronizacao_variantes v
    JOIN public.produtos_padronizacao pp ON pp.id = v.pad_id
    JOIN public.product_variants pv ON pv.id = v.variant_id AND pv.product_id = pp.product_id
   CROSS JOIN LATERAL (SELECT
        (NULLIF(btrim(v.color_name), '') IS NULL AND v.color_id IS NULL
           AND NULLIF(btrim(pv.color_name), '') IS NOT NULL)                                              AS cor_vazia,
        (NULLIF(btrim(v.color_name), '') IS NOT NULL
           AND lower(btrim(v.color_name)) = lower(btrim(COALESCE(pv.color_name, ''))))                    AS cor_igual) f
   CROSS JOIN LATERAL (VALUES
      ('capacity_ml',
        CASE WHEN COALESCE(v.capacity_ml, 0) = 0 AND COALESCE(pv.capacity_ml, 0) > 0 THEN to_jsonb(pv.capacity_ml) END),
      ('color_name',
        CASE WHEN f.cor_vazia THEN to_jsonb(pv.color_name) END),
      ('color_code',
        CASE WHEN (f.cor_vazia OR f.cor_igual) AND NULLIF(btrim(v.color_code), '') IS NULL
              AND NULLIF(btrim(pv.color_code), '') IS NOT NULL THEN to_jsonb(pv.color_code) END),
      ('color_hex',
        CASE WHEN (f.cor_vazia OR f.cor_igual) AND NULLIF(btrim(v.color_hex), '') IS NULL
              AND NULLIF(btrim(pv.color_hex), '') IS NOT NULL THEN to_jsonb(pv.color_hex) END),
      ('color_id',
        CASE WHEN (f.cor_vazia OR f.cor_igual) AND v.color_id IS NULL AND pv.color_id IS NOT NULL THEN to_jsonb(pv.color_id) END),
      ('color_origem',
        CASE WHEN (f.cor_vazia OR f.cor_igual) AND v.color_id IS NULL AND pv.color_id IS NOT NULL AND v.color_origem IS NULL
             THEN to_jsonb(CASE WHEN public.fn_match_canonical_color(pv.color_name, pv.color_hex) IS NOT DISTINCT FROM pv.color_id
                                THEN 'regra' ELSE 'legado' END) END)
   ) AS x(campo, depois)
   WHERE x.depois IS NOT NULL
     AND (p_produtos IS NULL OR pp.product_id = ANY (p_produtos))
     AND NOT EXISTS (SELECT 1 FROM public.produtos_padronizacao_variantes o
                      WHERE o.variant_id = v.variant_id AND o.id <> v.id);   -- variante do Ouro ligada a 2 linhas da Prata: ambígua, pula

  -- 2.3 grava, uma coluna por vez, com a cópia de segurança na mesma etapa.
  -- Ordem: color_name antes de color_id (CHECK chk_padvar_color_id_requer_nome).
  FOR r IN
    SELECT tabela, campo, count(*) AS n
      FROM _f24_alvo GROUP BY tabela, campo
     ORDER BY tabela, CASE campo WHEN 'color_name' THEN 1 WHEN 'color_id' THEN 2 ELSE 0 END, campo
  LOOP
    INSERT INTO public._bkp_f24_backfill_prata_20261211 (lote, tabela, linha_id, campo, supplier_id, origem_id, valor_antes, valor_depois)
    SELECT v_lote, a.tabela, a.linha_id, a.campo, a.supplier_id, a.origem_id, a.antes, a.depois
      FROM _f24_alvo a WHERE a.tabela = r.tabela AND a.campo = r.campo;

    EXECUTE format(
      'UPDATE public.%1$I t SET %2$I = (jsonb_populate_record(NULL::public.%1$I, jsonb_build_object(%2$L, a.depois))).%2$I '
      'FROM _f24_alvo a WHERE a.tabela = %1$L AND a.campo = %2$L AND a.linha_id = t.id '
      'AND (to_jsonb(t) -> %2$L) IS NOT DISTINCT FROM a.antes', r.tabela, r.campo);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n <> r.n THEN
      RAISE EXCEPTION 'F2.4: %.% atualizou % de % células (a Prata mudou durante a leitura); nada foi gravado', r.tabela, r.campo, v_n, r.n;
    END IF;
    v_total := v_total + v_n;
  END LOOP;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('tabela', t, 'fornecedor', f, 'campo', c, 'celulas', n) ORDER BY t, f, c), '[]'::jsonb)
    INTO v_resumo
    FROM (SELECT a.tabela AS t, COALESCE(s.code, a.supplier_id::text) AS f, a.campo AS c, count(*) AS n
            FROM _f24_alvo a LEFT JOIN public.suppliers s ON s.id = a.supplier_id GROUP BY 1, 2, 3) q;
  DROP TABLE IF EXISTS pg_temp._f24_alvo;

  -- religa os gatilhos que estavam ligados
  FOREACH v_t IN ARRAY COALESCE(v_trg_pad, '{}'::text[]) LOOP
    EXECUTE format('ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER %I', v_t);
  END LOOP;
  FOREACH v_t IN ARRAY COALESCE(v_trg_ppv, '{}'::text[]) LOOP
    EXECUTE format('ALTER TABLE public.produtos_padronizacao_variantes ENABLE TRIGGER %I', v_t);
  END LOOP;
  PERFORM set_config('app.write_source', COALESCE(v_ws_antes, ''), true);
  PERFORM set_config('app.f23_nao_reabrir', COALESCE(v_f23_antes, ''), true);

  RETURN jsonb_build_object('lote', v_lote, 'celulas', v_total, 'detalhe', v_resumo);
END;
$function$;

COMMENT ON FUNCTION public.fn_f24_backfill_ouro_para_prata(uuid[]) IS
  'F2.4: copia do Ouro para a Prata só o campo vazio na Prata e preenchido no Ouro (nunca sobrescreve, nunca apaga, não escreve no Ouro). Guarda antes/depois em _bkp_f24_backfill_prata_20261211. p_produtos limita a products.id. Idempotente. Devolve {lote, celulas, detalhe}.';

-- ── 3. desfazer (usado pelo rollback) ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_f24_desfaz_backfill(p_lote uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ws_antes text := current_setting('app.write_source', true);
  v_f23_antes text := current_setting('app.f23_nao_reabrir', true);
  v_trg_pad  text[];
  v_trg_ppv  text[];
  v_t        text;
  r          record;
  v_n        bigint;
  v_feitos   bigint := 0;
  v_pend     bigint;
BEGIN
  PERFORM set_config('lock_timeout', '60s', true);
  PERFORM set_config('app.write_source', 'migration', true);
  -- F2.3 (20261211030000): o gatilho que reabre a Prata 'promoted' quando muda campo que o Ouro consome não pode disparar
  -- promoção em massa por causa deste backfill (vale também se a F2.3 for aplicada antes desta migration)
  PERFORM set_config('app.f23_nao_reabrir', 'on', true);

  SELECT array_agg(tgname::text) INTO v_trg_pad FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  SELECT array_agg(tgname::text) INTO v_trg_ppv FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao_variantes'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER USER;
  ALTER TABLE public.produtos_padronizacao_variantes DISABLE TRIGGER USER;

  -- ordem inversa da gravação: color_id antes de color_name (CHECK chk_padvar_color_id_requer_nome)
  FOR r IN
    SELECT tabela, campo FROM public._bkp_f24_backfill_prata_20261211
     WHERE desfeito_em IS NULL AND (p_lote IS NULL OR lote = p_lote)
     GROUP BY tabela, campo
     ORDER BY tabela, CASE campo WHEN 'color_id' THEN 0 WHEN 'color_name' THEN 2 ELSE 1 END, campo
  LOOP
    -- só devolve a célula que ainda vale o "depois" (não desfaz o que uma pessoa ou rotina mudou depois)
    EXECUTE format(
      'WITH alvo AS (SELECT id, linha_id, valor_antes, valor_depois FROM public._bkp_f24_backfill_prata_20261211 '
      '               WHERE tabela = %1$L AND campo = %2$L AND desfeito_em IS NULL AND ($1 IS NULL OR lote = $1)), '
      'upd AS (UPDATE public.%1$I t SET %2$I = (jsonb_populate_record(NULL::public.%1$I, jsonb_build_object(%2$L, a.valor_antes))).%2$I '
      '         FROM alvo a WHERE a.linha_id = t.id AND (to_jsonb(t) -> %2$L) IS NOT DISTINCT FROM a.valor_depois RETURNING a.id) '
      'UPDATE public._bkp_f24_backfill_prata_20261211 b SET desfeito_em = now() FROM upd WHERE b.id = upd.id',
      r.tabela, r.campo) USING p_lote;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_feitos := v_feitos + v_n;
  END LOOP;

  SELECT count(*) INTO v_pend FROM public._bkp_f24_backfill_prata_20261211
   WHERE desfeito_em IS NULL AND (p_lote IS NULL OR lote = p_lote);

  FOREACH v_t IN ARRAY COALESCE(v_trg_pad, '{}'::text[]) LOOP
    EXECUTE format('ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER %I', v_t);
  END LOOP;
  FOREACH v_t IN ARRAY COALESCE(v_trg_ppv, '{}'::text[]) LOOP
    EXECUTE format('ALTER TABLE public.produtos_padronizacao_variantes ENABLE TRIGGER %I', v_t);
  END LOOP;
  PERFORM set_config('app.write_source', COALESCE(v_ws_antes, ''), true);
  PERFORM set_config('app.f23_nao_reabrir', COALESCE(v_f23_antes, ''), true);

  RETURN jsonb_build_object('restauradas', v_feitos, 'nao_restauradas', v_pend);
END;
$function$;

COMMENT ON FUNCTION public.fn_f24_desfaz_backfill(uuid) IS
  'F2.4: devolve à Prata o valor de antes de cada célula preenchida por fn_f24_backfill_ouro_para_prata, só onde ela ainda vale o depois; marca desfeito_em (não apaga linha da cópia). Devolve {restauradas, nao_restauradas}.';

-- só o dono (postgres) e o service_role executam; nunca PUBLIC/anon/authenticated
REVOKE ALL ON FUNCTION public.fn_f24_backfill_ouro_para_prata(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_f24_desfaz_backfill(uuid) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_f24_backfill_ouro_para_prata(uuid[]) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_f24_desfaz_backfill(uuid) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_f24_backfill_ouro_para_prata(uuid[]) FROM authenticated;
    REVOKE ALL ON FUNCTION public.fn_f24_desfaz_backfill(uuid) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_f24_backfill_ouro_para_prata(uuid[]) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_f24_desfaz_backfill(uuid) TO service_role;
  END IF;
END $$;

-- ── 4. aplica o backfill ────────────────────────────────────────────────────
DO $$
DECLARE v jsonb;
BEGIN
  v := public.fn_f24_backfill_ouro_para_prata();
  RAISE NOTICE 'F2.4: % células da Prata preenchidas a partir do Ouro (lote %)', v ->> 'celulas', v ->> 'lote';
END $$;
