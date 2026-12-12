-- Migration: 20261209150000_esteira_vinculo_prata_e_variacoes_asia
-- Rollback: supabase/rollbacks/20261209150000_rollback.sql
-- Pacote F2.3 (BSG). Corrige duas falhas do cenario 1 ("produto novo") da bateria tests/sql/esteira/ (#4680).
--
-- 1) Produto novo promovido sai sem products.padronizacao_id (XBZ, Spot, Asia, Só Marcas).
--    Causa (medida na copia de 02/12): fn_promote_padronizacao grava produtos_padronizacao.product_id (Prata -> Ouro),
--    mas nunca grava products.padronizacao_id (Ouro -> Prata); a string nao aparece no corpo da funcao. A correcao
--    antiga (20260928212000, pendente) reescreve a funcao inteira, que hoje e reescrita por 7 PRs empilhadas
--    (#4657/#4660/#4661/#4663/#4666/#4681). Para nao colidir com elas, o vinculo nasce num GATILHO da Prata:
--    quando uma linha de produtos_padronizacao vira 'promoted' com product_id, o produto recebe padronizacao_id
--    (so se estiver vazio; nunca troca um vinculo existente). Vale para qualquer chamador da promocao.
--    Backfill: produtos ja existentes sem vinculo so entram se a ligacao for segura (a Prata 'promoted' aponta para
--    o produto, e do mesmo fornecedor, e e a unica Prata do produto, e nenhuma outra linha de produto usa essa
--    Prata). Copia do estado anterior em public._bkp_products_padronizacao_id_20261209150000 (rollback). So a coluna padronizacao_id muda (gatilhos de usuario de products desligados so durante o preenchimento; updated_at e o resto da linha ficam iguais).
--
-- 2) Asia sai sem custo/preco e com 1 variante em vez de N.
--    Causas: (a) a linha da API oficial (fn_ingest_asia_api_batch, grao = pai, lista "variacoes") passava por
--    fn_standardize_variant, cujo ramo da Asia le chaves planas (var_referencia, var_cor_nome...) da carga antiga
--    por variacao (api_rest): gerava UMA variante (a propria referencia do pai) e ignorava "variacoes";
--    (b) o de-para da Asia tinha preco -> cost_price so para a tabela 'produtos_padronizacao', que
--    fn_standardize_raw nao le (le target_table='products'), entao a Prata ficava sem custo e o Ouro tambem;
--    (c) fn_derive_parent_ref dava o pai 'REFP' (sufixo P) para essa linha, criando um produto fantasma ao lado
--    do produto real REF que ja tem as variantes da carga antiga (492 de 493 referencias na copia).
--    Correcao: fn_standardize_asia_variacoes (novo) cria uma variante da Prata por variacao, com custo (preco da
--    variacao ou do pai), cor, estoque e previsao; fn_standardize_supplier chama a funcao nova para a linha com
--    "variacoes"; fn_derive_parent_ref passa a dar como pai a propria referencia para essa linha; mapeamento
--    preco -> products.cost_price para a Asia (linha nova no de-para; a antiga fica como esta).
--    Nada e apagado: o produto fantasma REFP e as variantes antigas ficam como estao.
--
-- Funcoes substituidas (corpo = o do banco em 02/12 + as linhas marcadas "F2.3"): fn_derive_parent_ref,
-- fn_standardize_supplier. Nenhuma PR aberta recria essas duas (a #4676 captura fn_standardize_supplier com o
-- mesmo corpo do banco; esta versao vem depois). NAO mexe em fn_promote_padronizacao, fn_promote_supplier nem
-- fn_ingest_asia_api_batch (#4671, #4677, cadeia #4657...#4681).
-- Atencao: a 20260610120300 (fn_derive_parent_ref config-driven, ainda nao aplicada) reescreve a mesma funcao;
-- se for aplicada DEPOIS desta, perde o ramo "variacoes" da Asia.

-- ============================================================================
-- 1) Vinculo Ouro -> Prata
-- ============================================================================
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_products_padronizacao_id_20261209150000 (
  product_id            uuid PRIMARY KEY,
  padronizacao_id_antes uuid,
  copiado_em            timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_products_padronizacao_id_20261209150000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_products_padronizacao_id_20261209150000 FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public._bkp_products_padronizacao_id_20261209150000 TO service_role;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_products_padronizacao_id_20261209150000 IS
  'F2.3: produtos que receberam products.padronizacao_id no backfill da migration 20261209150000 (valor anterior: sempre NULL). Usada so pelo rollback.';

CREATE OR REPLACE FUNCTION public.fn_products_vincular_padronizacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Gatilho da Prata: so roda quando a linha vira 'promoted' com product_id. O produto so recebe o vinculo se
  -- estiver vazio (nunca troca um vinculo existente) e se o produto for do mesmo fornecedor da Prata.
  UPDATE public.products p
     SET padronizacao_id = NEW.id
   WHERE p.id = NEW.product_id
     AND p.padronizacao_id IS NULL
     AND p.supplier_id IS NOT DISTINCT FROM NEW.supplier_id;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_products_vincular_padronizacao() FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.fn_products_vincular_padronizacao() IS
  'F2.3: gatilho AFTER em produtos_padronizacao. Quando a Prata vira promoted com product_id, grava products.padronizacao_id (so se vazio, mesmo fornecedor). Funcao de gatilho: sem EXECUTE para anon/authenticated.';

DROP TRIGGER IF EXISTS trg_pad_vincula_produto ON public.produtos_padronizacao;
CREATE TRIGGER trg_pad_vincula_produto
  AFTER INSERT OR UPDATE OF status, product_id ON public.produtos_padronizacao
  FOR EACH ROW
  WHEN (NEW.status = 'promoted' AND NEW.product_id IS NOT NULL)
  EXECUTE FUNCTION public.fn_products_vincular_padronizacao();

-- Backfill: so ligacao segura.
DO $backfill$
DECLARE v_n int; v_trg text[]; v_t text;
BEGIN
  INSERT INTO public._bkp_products_padronizacao_id_20261209150000 (product_id, padronizacao_id_antes)
  SELECT p.id, p.padronizacao_id
    FROM public.products p
    JOIN public.produtos_padronizacao pp ON pp.product_id = p.id
   WHERE p.padronizacao_id IS NULL
     AND pp.status = 'promoted'
     AND pp.supplier_id = p.supplier_id
     AND (SELECT count(*) FROM public.produtos_padronizacao x WHERE x.product_id = p.id) = 1
     AND NOT EXISTS (SELECT 1 FROM public.products o WHERE o.padronizacao_id = pp.id)
  ON CONFLICT (product_id) DO NOTHING;

  -- So a coluna padronizacao_id muda: os gatilhos de usuario de products (updated_at, SEO, busca, preco...)
  -- ficam desligados durante o preenchimento e voltam ao estado que tinham (so os que estavam ligados).
  SELECT array_agg(tgname::text) INTO v_trg
    FROM pg_trigger WHERE tgrelid = 'public.products'::regclass AND NOT tgisinternal AND tgenabled = 'O';
  ALTER TABLE public.products DISABLE TRIGGER USER;

  UPDATE public.products p
     SET padronizacao_id = pp.id
    FROM public.produtos_padronizacao pp, public._bkp_products_padronizacao_id_20261209150000 b
   WHERE b.product_id = p.id
     AND pp.product_id = p.id
     AND p.padronizacao_id IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  FOREACH v_t IN ARRAY COALESCE(v_trg, ARRAY[]::text[]) LOOP
    EXECUTE format('ALTER TABLE public.products ENABLE TRIGGER %I', v_t);
  END LOOP;
  RAISE NOTICE 'F2.3: % produtos religados a Prata', v_n;
END
$backfill$;

-- ============================================================================
-- 2) Asia: custo, variantes e pai da linha da API oficial
-- ============================================================================
-- 2a) preco -> products.cost_price (a linha antiga, target_table 'produtos_padronizacao', nao e lida)
INSERT INTO public.supplier_field_mappings
  (supplier_id, source_field, source_path, target_table, target_field, transform_type, transform_config, is_active, priority)
VALUES
  ('d2734e23-d633-4819-bb15-e51aa44e2118', 'preco', 'preco', 'products', 'cost_price', 'cast', '{"type": "numeric"}'::jsonb, true, 19)
ON CONFLICT (supplier_id, source_field, target_table, target_field) DO UPDATE SET is_active = true;

-- 2b) pai da linha da API oficial
CREATE OR REPLACE FUNCTION public.fn_derive_parent_ref(p_supplier_id uuid, p_variant_ref text, p_raw jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF p_variant_ref IS NULL OR TRIM(p_variant_ref) = '' THEN
    RETURN NULL;
  END IF;

  -- Spot | Stricker
  IF p_supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0' THEN
    RETURN COALESCE(NULLIF(TRIM(p_raw->>'ProdReference'), ''), p_variant_ref);
  END IF;

  -- XBZ Brindes
  IF p_supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900' THEN
    RETURN COALESCE(NULLIF(TRIM(p_raw->>'CodigoAmigavel'), ''),
                   regexp_replace(p_variant_ref, '-[^-]*$', ''));
  END IF;

  -- Asia Import: usa raw_data->>'referencia' quando está presente E é diferente da variante.
  -- Esse campo foi corrigido na migration asia_bronze_fix_referencia_pai (antes era == var).
  -- Fallback: heurística sufixo-P para registros legados/descontinuados sem o campo.
  IF p_supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118' THEN
    -- F2.3 (BSG): linha da API oficial = grão pai, com a lista "variacoes". O pai e a propria referencia
    -- (as variacoes viram variantes sob ele); o sufixo "P" so vale para linha sem lista de variacoes.
    IF jsonb_typeof(p_raw -> 'variacoes') = 'array'
       AND NULLIF(TRIM(p_raw->>'referencia'), '') IS NOT NULL THEN
      RETURN TRIM(p_raw->>'referencia');
    END IF;
    IF p_raw IS NOT NULL
       AND NULLIF(TRIM(p_raw->>'referencia'), '') IS NOT NULL
       AND (p_raw->>'referencia') IS DISTINCT FROM p_variant_ref THEN
      RETURN TRIM(p_raw->>'referencia');
    END IF;
    -- fallback heurístico
    IF position('-' IN p_variant_ref) > 0 THEN
      RETURN regexp_replace(p_variant_ref, '-[^-]*$', '');
    ELSE
      RETURN p_variant_ref || 'P';
    END IF;
  END IF;

  -- Só Marcas: 1:1
  IF p_supplier_id = '841cd690-210a-422a-908c-7676828db272' THEN
    RETURN p_variant_ref;
  END IF;

  -- Demais: corte no último hífen
  IF position('-' IN p_variant_ref) > 0 THEN
    RETURN regexp_replace(p_variant_ref, '-[^-]*$', '');
  END IF;
  RETURN p_variant_ref;
END;
$function$;

-- 2c) uma variante da Prata por variacao
CREATE OR REPLACE FUNCTION public.fn_standardize_asia_variacoes(p_raw_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r          public.supplier_products_raw%ROWTYPE;
  v_asia     constant uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_parent   text;
  it         jsonb;
  v_ref      text; v_cname text; v_chex text; v_stock int; v_cost numeric; v_nd1 date; v_nq1 int;
  v_col      RECORD; v_fname text; v_fcode text; v_fhex text; v_canonical_id uuid;
  v_n        int := 0;
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'raw_nao_encontrado'); END IF;
  IF r.supplier_id <> v_asia OR jsonb_typeof(r.raw_data -> 'variacoes') <> 'array' THEN
    RETURN jsonb_build_object('success', true, 'handled', false);
  END IF;
  v_parent := public.fn_derive_parent_ref(r.supplier_id, r.supplier_reference, r.raw_data);

  FOR it IN SELECT e FROM jsonb_array_elements(r.raw_data -> 'variacoes') AS t(e) LOOP
    v_ref := NULLIF(TRIM(it ->> 'referencia'), '');
    CONTINUE WHEN v_ref IS NULL;
    v_cname := COALESCE(NULLIF(TRIM(it #>> '{atributos,cor,value}'), ''), NULLIF(TRIM(it #>> '{atributos,cor,name}'), ''));
    v_chex  := NULLIF(TRIM(it #>> '{atributos,cor,hexadecimal}'), '');
    v_stock := GREATEST(0, public.fn_safe_int(it ->> 'qtd_estoque'));
    v_cost  := public.fn_safe_num(COALESCE(NULLIF(TRIM(it ->> 'preco'), ''), r.raw_data ->> 'preco'));
    IF v_cost IS NOT NULL AND (v_cost < 0 OR v_cost > 999999.9999) THEN v_cost := NULL; END IF;
    v_nd1 := CASE WHEN (it -> 'previsao_entrega' -> 0 ->> 'data') ~ '^\d{4}-\d{2}-\d{2}'
                  THEN LEFT(it -> 'previsao_entrega' -> 0 ->> 'data', 10)::date END;
    v_nq1 := public.fn_safe_int(it -> 'previsao_entrega' -> 0 ->> 'quantidade');

    SELECT * INTO v_col FROM public.fn_match_supplier_color(r.supplier_id, NULL, NULL, v_cname, v_chex);
    v_fname := public.fn_normalize_product_name(COALESCE(v_col.color_name, v_cname));
    v_fcode := v_col.color_code;
    v_fhex  := COALESCE(v_col.color_hex, v_chex);
    v_canonical_id := public.fn_match_canonical_color(v_fname, v_fhex);

    INSERT INTO public.produtos_padronizacao_variantes AS pv (
      raw_id, supplier_id, parent_reference, variant_reference, sku, supplier_sku,
      color_name, color_code, color_hex, color_id,
      stock_quantity, cost_price, is_active, status, next_quantity_1, next_date_1
    ) VALUES (
      r.id, r.supplier_id, v_parent, v_ref, 'ASIA-' || v_ref, v_ref,
      v_fname, v_fcode, v_fhex, v_canonical_id,
      v_stock, v_cost, true, 'standardized'::public.produtos_padronizacao_status, v_nq1, v_nd1
    )
    ON CONFLICT (supplier_id, variant_reference) DO UPDATE SET
      raw_id = EXCLUDED.raw_id, parent_reference = EXCLUDED.parent_reference, sku = EXCLUDED.sku,
      supplier_sku = EXCLUDED.supplier_sku, color_name = EXCLUDED.color_name, color_code = EXCLUDED.color_code,
      color_hex = EXCLUDED.color_hex, color_id = COALESCE(EXCLUDED.color_id, pv.color_id),
      stock_quantity = EXCLUDED.stock_quantity, cost_price = EXCLUDED.cost_price,
      is_active = EXCLUDED.is_active, status = EXCLUDED.status,
      next_quantity_1 = EXCLUDED.next_quantity_1, next_date_1 = EXCLUDED.next_date_1,
      updated_at = now();
    v_n := v_n + 1;
  END LOOP;

  IF v_n = 0 THEN RETURN jsonb_build_object('success', true, 'handled', false); END IF;
  RETURN jsonb_build_object('success', true, 'handled', true, 'parent', v_parent, 'variantes', v_n);
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_standardize_asia_variacoes(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_standardize_asia_variacoes(uuid) TO service_role;
COMMENT ON FUNCTION public.fn_standardize_asia_variacoes(uuid) IS
  'F2.3: padroniza a linha da API oficial da Asia (grao pai, lista "variacoes") em uma variante da Prata por variacao. Chamada por fn_standardize_supplier. handled=false quando a linha nao tem variacao com referencia (cai no caminho antigo).';

-- 2d) fn_standardize_supplier chama a funcao nova para a linha com "variacoes"
CREATE OR REPLACE FUNCTION public.fn_standardize_supplier(p_supplier_id uuid, p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_raw         RECORD;
  v_par         RECORD;
  v_vres        jsonb;
  v_pres        jsonb;
  v_variants    integer := 0;
  v_parents     integer := 0;
  v_erros       integer := 0;
  v_err_amostra jsonb   := '[]'::jsonb;
  v_touched     text[]  := ARRAY[]::text[];
  v_t0          timestamptz := clock_timestamp();
  v_asia        constant uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior';
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtext('fn_standardize_supplier:'||p_supplier_id::text)::bigint) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado',
                              'supplier_id', p_supplier_id);
  END IF;

  PERFORM set_config('app.write_source', 'pipeline', true);

  FOR v_raw IN
      SELECT id, supplier_reference,
             (jsonb_typeof(raw_data -> 'variacoes') = 'array') AS tem_variacoes
      FROM public.supplier_products_raw
      WHERE supplier_id = p_supplier_id
        AND status = 'pending'
      ORDER BY imported_at NULLS LAST
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      -- F2.3 (BSG): linha da API oficial da Asia (grao pai, lista "variacoes") vira uma variante por variacao
      v_vres := NULL;
      IF p_supplier_id = v_asia AND v_raw.tem_variacoes THEN
        v_vres := public.fn_standardize_asia_variacoes(v_raw.id);
        IF NOT COALESCE((v_vres->>'handled')::boolean, false) THEN v_vres := NULL; END IF;
      END IF;
      IF v_vres IS NULL THEN
        v_vres := public.fn_standardize_variant(v_raw.id);
      END IF;
      IF NOT COALESCE((v_vres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'variante_falhou:%', COALESCE(v_vres->>'error', 'desconhecido');
      END IF;
      v_variants := v_variants + COALESCE((v_vres->>'variantes')::int, 1);
      v_touched  := array_append(v_touched, COALESCE(v_vres->>'parent', ''));
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('raw_id', v_raw.id, 'stage', 'variant', 'erro', SQLERRM);
      END IF;
      BEGIN
        UPDATE public.supplier_products_raw r
           SET process_errors = jsonb_build_object(
                 'stage','standardize','erro', SQLERRM, 'at', now())
         WHERE r.id = v_raw.id AND r.status IN ('pending','failed');
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END;
  END LOOP;

  FOR v_par IN
      SELECT DISTINCT parent_reference
      FROM public.produtos_padronizacao_variantes
      WHERE supplier_id = p_supplier_id
        AND parent_reference = ANY(v_touched)
        AND NULLIF(parent_reference, '') IS NOT NULL
  LOOP
    BEGIN
      v_pres := public.fn_standardize_parent(p_supplier_id, v_par.parent_reference);
      IF NOT COALESCE((v_pres->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'pai_falhou_status_%: %', COALESCE(v_pres->>'status','?'),
          COALESCE(v_pres->>'error', v_pres->'errors'->0->>'error', 'sem_detalhe');
      END IF;
      v_parents := v_parents + 1;
    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      IF jsonb_array_length(v_err_amostra) < 10 THEN
        v_err_amostra := v_err_amostra
          || jsonb_build_object('parent', v_par.parent_reference, 'stage', 'parent', 'erro', SQLERRM);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true, 'supplier_id', p_supplier_id,
    'variantes_padronizadas', v_variants,
    'pais_padronizados', v_parents,
    'erros', v_erros, 'amostra_erros', v_err_amostra,
    'segundos', round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 1));
END $function$;
