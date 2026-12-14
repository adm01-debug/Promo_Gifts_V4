CREATE OR REPLACE FUNCTION public.fn_f24_backfill_ouro_para_prata(p_produtos uuid[] DEFAULT NULL::uuid[])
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
$function$
