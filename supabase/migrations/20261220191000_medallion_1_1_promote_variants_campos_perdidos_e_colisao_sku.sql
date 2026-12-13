-- Migration: 20261220191000_medallion_1_1_promote_variants_campos_perdidos_e_colisao_sku
-- Bloco 1.1 do plano Medallion (Opção A, v3.3): fn_promote_variants_of_parent deixa de perder campos da Prata,
-- passa a criar a fonte de custo (VSS) de toda variante e recusa colisão de SKU entre produtos.
--
-- Rollback: supabase/rollbacks/20261220191000_rollback.sql (devolve a função ao corpo anterior e os dados ao backup).
--
-- CORPO ANTERIOR (reconstruído, sem leitura de produção nesta rodada): baseline supabase/baseline/20261210160000_baseline_schema.sql
-- (CREATE OR REPLACE FUNCTION fn_promote_variants_of_parent, linhas 41159-41252) + migrations da main com versão > 20261210160000
-- (conferidas uma a uma: 20261220120000 [0.4] só mexeu em ACL; 20261220160000 [1.2] só chama a função; 20261223130000 só
-- restaurou o search_path 'public, extensions'; nenhuma outra redefine o corpo). md5(pg_get_functiondef) do corpo reconstruído,
-- calculado em Postgres 17 descartável com baseline + migrations: f00869f0b5dc1a265805483aa877101e. NÃO VERIFICADO contra produção.
--
-- CAUSA (todas lidas no corpo, não em dado):
--  1. SKU de outro produto: o corpo lia `v_existing_pid` (produto dono do SKU) e nunca comparava com o produto pai (`v_pid`).
--     Uma variante com SKU que já pertence a outro produto era atualizada e ganhava a fonte de custo deste fornecedor.
--  2. Campos perdidos Prata -> Ouro. A Prata (produtos_padronizacao_variantes) guarda e a VSS (variant_supplier_sources) tem coluna,
--     mas o INSERT/UPDATE da VSS só levava cost_price, supplier_sku e cor: supplier_thumbnail, supplier_images, supplier_videos,
--     sale_multiplier, cost_price_2, min_qty_1..5 e as janelas next_quantity_1..6 / next_date_1..6 (estas também em product_variants,
--     que tem as colunas) nunca chegavam ao Ouro por esta função.
--  3. `IF pv.cost_price > 0`: variante com custo 0/NULL ficava SEM linha na VSS (chk_vss_cost_price_not_zero aceita NULL, não 0).
--
-- O QUE MUDA:
--  A. Colisão de SKU: a variante cujo SKU pertence a outro produto NÃO é promovida: erro 'sku_colisao_entre_produtos' gravado em
--     supplier_products_raw.process_errors (só raw pending/failed; chk_spr_no_processed_with_errors), RAISE WARNING, contador
--     `colisoes_sku` + `amostra_colisoes` no jsonb de retorno, e o laço segue com as demais variantes do pai.
--     ESCOLHA (o plano pedia RAISE EXCEPTION): a exceção NÃO é propagada porque derrubaria o chamador. Conferido no corpo vivo
--     reconstruído: process_pending_batches (laço de variantes órfãs, `v_vp := fn_promote_variants_of_parent(...)` sem BEGIN/EXCEPTION)
--     abortaria a execução inteira do cron 273 a cada ciclo (todos os fornecedores seguintes ficam parados e o trabalho do ciclo é
--     desfeito); fn_sm_to_silver (PERFORM, baseline linha 48005) e fn_spot_process_ref (baseline linha 49905)
--     também não tratam. Só fn_promote_supplier tem BEGIN/EXCEPTION por pai (e ali a exceção desfaria o pai inteiro, inclusive as
--     variantes sem colisão, a cada ciclo). Provado em tests/sql/medallion-1-1 (cenário 0.6: com exceção, process_pending_batches aborta).
--  B. Propaga Prata -> VSS: supplier_thumbnail, supplier_images, supplier_videos, sale_multiplier, cost_price_2, min_qty_1..5,
--     next_quantity_1..6, next_date_1..6; Prata -> product_variants: next_quantity_1..6, next_date_1..6 (só PV tem trg_zzz_sync_next_entry_cols,
--     que deriva next_entry_*; a VSS não tem essas colunas). Só as colunas que existem nas duas pontas (conferido no baseline).
--     NÃO propaga cost_price_1/3/4/5 (existem nas duas pontas, mas o plano lista só cost_price_2): fica como próximo passo.
--  C. `IF pv.cost_price > 0` -> NULLIF(pv.cost_price, 0); a VSS nasce sempre (exceto produto sem organization_id, NOT NULL na VSS).
--  D. COALESCE(novo, atual) em todo campo opcional da VSS (supplier_sku, cor, thumbnail, imagens, vídeos, multiplicador, faixas, janelas);
--     '[]' e zero contam como "sem dado novo". Janela: só data futura (> CURRENT_DATE, igual ao Passo 3 da 0.1 para product_variants), a
--     quantidade acompanha a data, e a janela da Prata só substitui a do Ouro quando existe (a rotina de estoque 0.1/0.2 é quem limpa).
--     VSS nova recebe quantity = estoque que a variante JÁ tem no Ouro (só se não há outra fonte ativa), para o gatilho
--     fn_sync_product_stock_cache não zerar o cache do produto; nunca lê o estoque da Prata (não regride estoque; stock_quantity de
--     product_variants segue exatamente como antes).
--  E. Backfill idempotente (mesma migration, só preenche lacuna, nunca sobrescreve dado válido): variantes promovidas cuja VSS falta ou
--     tem campo vazio recebem o dado da Prata; product_variants ativas recebem janelas futuras que estão NULL; rebuild de color_swatches
--     só nos produtos tocados. Backup antes de qualquer UPDATE: public._bkp_pvp_vss_20261213, public._bkp_pvp_pv_20261213, public._bkp_pvp_products_20261213 (RLS, só service_role lê).
--
-- NÃO FAZ: não altera ACL/dono/proconfig (conferidos no fim), não toca nas demais funções, não apaga linha, não desativa produto.
--
-- TRAVA DE DERIVA: md5(pg_get_functiondef) do vivo tem de ser o do corpo reconstruído (f00869f0b5dc1a265805483aa877101e) ou o pós-migration (6c85c3952bc9113663dbe85149488ace).
-- Outro valor = RAISE EXCEPTION (reler a função viva e refazer a migration).
--
-- CONSULTAS DE CONFERÊNCIA (somente leitura, rodar em produção ANTES de aplicar e DEPOIS; os números do plano v3.3
-- [2.536 thumbnail, 909 next_date_1, 292 min_qty_1, 77 cost_price_2, 14 images, 7 videos, 2 sale_multiplier, 53 variantes sem VSS]
-- vêm de cópia restaurada e são NÃO VERIFICADO; depois do apply tudo abaixo deve ser 0, exceto o que a nota disser):
--
--   -- (1) campos da Prata que a VSS não tem (variantes promovidas do pai correto)
--   SELECT count(*) FILTER (WHERE a.supplier_thumbnail IS NOT NULL AND length(a.supplier_thumbnail) <= 500 AND v.supplier_thumbnail IS NULL) AS thumb,
--          count(*) FILTER (WHERE a.next_date_1 > CURRENT_DATE AND v.next_date_1 IS NULL)                                                   AS next_date_1,
--          count(*) FILTER (WHERE a.min_qty_1 > 0 AND v.min_qty_1 IS NULL)                                                                  AS min_qty_1,
--          count(*) FILTER (WHERE a.cost_price_2 > 0 AND v.cost_price_2 IS NULL)                                                            AS cost_price_2,
--          count(*) FILTER (WHERE jsonb_typeof(a.supplier_images) = 'array' AND jsonb_array_length(a.supplier_images) > 0
--                                 AND COALESCE(jsonb_array_length(NULLIF(v.supplier_images, 'null'::jsonb)), 0) = 0)                       AS images,
--          count(*) FILTER (WHERE jsonb_typeof(a.supplier_videos) = 'array' AND jsonb_array_length(a.supplier_videos) > 0
--                                 AND COALESCE(jsonb_array_length(NULLIF(v.supplier_videos, 'null'::jsonb)), 0) = 0)                       AS videos,
--          count(*) FILTER (WHERE a.sale_multiplier > 1 AND COALESCE(v.sale_multiplier, 1) = 1)                                             AS sale_multiplier
--     FROM public.produtos_padronizacao_variantes a
--     JOIN public.product_variants pv ON pv.id = a.variant_id
--     JOIN public.products p ON p.id = pv.product_id AND p.supplier_id = a.supplier_id AND p.supplier_reference = a.parent_reference
--     JOIN public.variant_supplier_sources v ON v.variant_id = a.variant_id AND v.supplier_id = a.supplier_id
--    WHERE a.status = 'promoted';
--   -- (2) variantes promovidas sem VSS do fornecedor (só as de produto com organization_id preenchido são criadas)
--   SELECT count(*) AS sem_vss, count(*) FILTER (WHERE p.organization_id IS NULL) AS sem_vss_produto_sem_org
--     FROM public.produtos_padronizacao_variantes a
--     JOIN public.product_variants pv ON pv.id = a.variant_id
--     JOIN public.products p ON p.id = pv.product_id AND p.supplier_id = a.supplier_id AND p.supplier_reference = a.parent_reference
--    WHERE a.status = 'promoted'
--      AND NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources v WHERE v.variant_id = a.variant_id AND v.supplier_id = a.supplier_id);
--   -- (3) colisões de SKU hoje (variante da Prata cujo SKU já é de outro produto: NÃO sobem com a função nova; devem ser tratadas pelo dono)
--   SELECT a.id AS variante_prata, a.sku, pv.product_id AS produto_dono_do_sku, p.id AS produto_pai
--     FROM public.produtos_padronizacao_variantes a
--     JOIN public.products p ON p.supplier_id = a.supplier_id AND p.supplier_reference = a.parent_reference
--     JOIN public.product_variants pv ON pv.sku = a.sku
--    WHERE a.status IN ('standardized', 'promoted') AND pv.product_id <> p.id;
--   -- (4) a função viva e o md5 esperado
--   SELECT md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure));
--   -- depois do apply: contagens do backfill (linhas gravadas nas tabelas de backup)
--   SELECT bkp_op, count(*) FROM public._bkp_pvp_vss_20261213 GROUP BY 1;  SELECT count(*) FROM public._bkp_pvp_pv_20261213;  SELECT count(*) FROM public._bkp_pvp_products_20261213;
--
-- Idempotente: reaplicar não muda nada (a trava aceita o corpo novo; o backfill só preenche lacuna e o backup usa ON CONFLICT DO NOTHING).

SET LOCAL lock_timeout = '15s';

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Trava de deriva
-- ---------------------------------------------------------------------------------------------------------------
DO $guard$
DECLARE
  v_oid regprocedure := to_regprocedure('public.fn_promote_variants_of_parent(uuid,text)');
  v_md5 text;
BEGIN
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'deriva: public.fn_promote_variants_of_parent(uuid,text) não existe';
  END IF;
  v_md5 := md5(pg_get_functiondef(v_oid));
  IF v_md5 NOT IN ('f00869f0b5dc1a265805483aa877101e', '6c85c3952bc9113663dbe85149488ace') THEN
    RAISE EXCEPTION 'deriva: fn_promote_variants_of_parent tem md5 %, esperado f00869f0b5dc1a265805483aa877101e (corpo reconstruído) ou 6c85c3952bc9113663dbe85149488ace (pós-migration). Reler pg_get_functiondef e refazer a migration.', v_md5;
  END IF;
END
$guard$;

-- ACL, dono e configuração: CREATE OR REPLACE preserva dono e ACL; captura antes para provar no fim (proconfig vem da própria definição).
DROP TABLE IF EXISTS pg_temp._pvp_acl_antes;
CREATE TEMP TABLE _pvp_acl_antes AS
SELECT pg_get_userbyid(p.proowner) AS dono, p.proacl::text AS acl, p.proconfig::text AS config,
       p.prosecdef AS secdef, p.provolatile AS volat, p.proisstrict AS strict, p.prorettype::regtype::text AS ret
  FROM pg_proc p
 WHERE p.oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A função
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_pid uuid; v_org uuid; pv RECORD; v_vid uuid; v_count int := 0; v_attrs jsonb;
  v_existing_pid uuid;
  -- 1.1 (Medallion): colisao de SKU entre produtos e campos opcionais da Prata -> Ouro
  v_colisoes int := 0; v_col_amostra jsonb := '[]'::jsonb;
  v_cost numeric; v_cp2 numeric; v_thumb text; v_imgs jsonb; v_vids jsonb; v_mult int;
  v_mq1 int; v_mq2 int; v_mq3 int; v_mq4 int; v_mq5 int;
  v_nd date[]; v_nq int[];
BEGIN
  PERFORM set_config('app.write_source','pipeline',true);
  SELECT id, organization_id INTO v_pid, v_org FROM public.products
  WHERE supplier_id=p_supplier_id AND supplier_reference=p_parent_reference;
  IF v_pid IS NULL THEN RETURN jsonb_build_object('success',false,'error','produto_pai_nao_promovido','parent',p_parent_reference); END IF;

  FOR pv IN
    SELECT * FROM public.produtos_padronizacao_variantes
    WHERE supplier_id=p_supplier_id AND parent_reference=p_parent_reference AND status='standardized'
  LOOP
    -- M2 2026-06-11: tamanho entra nos attributes (jsonb_strip_nulls ignora NULL)
    v_attrs := jsonb_strip_nulls(jsonb_build_object('cor', pv.color_name, 'codigo_cor', pv.color_code, 'hex', pv.color_hex, 'tamanho', pv.size_code));

    SELECT id, product_id INTO v_vid, v_existing_pid FROM public.product_variants WHERE sku = pv.sku;
    IF v_vid IS NULL THEN
      SELECT id, product_id INTO v_vid, v_existing_pid FROM public.product_variants
      WHERE product_id=v_pid AND supplier_sku=pv.supplier_sku;
    END IF;

    -- 1.1 (Medallion): o SKU ja existe em OUTRO produto. Antes esse v_existing_pid era lido e nunca comparado: a variante
    -- alheia era atualizada e ganhava a fonte de custo deste fornecedor. Agora a variante e recusada com o erro
    -- 'sku_colisao_entre_produtos' (gravado no raw e devolvido em colisoes_sku) e o laco segue com as demais: lancar a excecao
    -- derrubaria process_pending_batches (laco de orfas sem tratamento) e o pai inteiro em fn_promote_supplier.
    IF v_vid IS NOT NULL AND v_existing_pid IS DISTINCT FROM v_pid THEN
      v_colisoes := v_colisoes + 1;
      IF jsonb_array_length(v_col_amostra) < 10 THEN
        v_col_amostra := v_col_amostra || jsonb_build_object('sku', pv.sku, 'variante_prata', pv.id,
                                                              'produto_dono_do_sku', v_existing_pid, 'produto_pai', v_pid);
      END IF;
      RAISE WARNING 'fn_promote_variants_of_parent: sku_colisao_entre_produtos sku=% (dono=%, pai=%, fornecedor=%)',
        pv.sku, v_existing_pid, v_pid, p_supplier_id;
      IF pv.raw_id IS NOT NULL THEN
        BEGIN
          UPDATE public.supplier_products_raw r
             SET process_errors = jsonb_build_object('stage','promote_variants','erro','sku_colisao_entre_produtos',
                                                     'sku', pv.sku, 'produto_dono_do_sku', v_existing_pid, 'produto_pai', v_pid)
           WHERE r.id = pv.raw_id AND r.status IN ('pending','failed')
             AND r.process_errors IS DISTINCT FROM jsonb_build_object('stage','promote_variants','erro','sku_colisao_entre_produtos',
                                                     'sku', pv.sku, 'produto_dono_do_sku', v_existing_pid, 'produto_pai', v_pid);
        EXCEPTION WHEN OTHERS THEN NULL;  -- registrar o erro nunca pode derrubar a promocao das demais variantes
        END;
      END IF;
      CONTINUE;
    END IF;

    -- 1.1 (Medallion): campos opcionais da Prata. NULL = "sem dado novo": o UPDATE usa COALESCE(novo, atual) e nunca apaga dado valido.
    v_cost  := NULLIF(pv.cost_price, 0);
    v_cp2   := NULLIF(pv.cost_price_2, 0);
    v_thumb := CASE WHEN length(pv.supplier_thumbnail) <= 500 THEN NULLIF(btrim(pv.supplier_thumbnail), '') END;  -- VSS.supplier_thumbnail e varchar(500)
    v_imgs  := CASE WHEN jsonb_typeof(pv.supplier_images) = 'array' AND jsonb_array_length(pv.supplier_images) > 0 THEN pv.supplier_images END;
    v_vids  := CASE WHEN jsonb_typeof(pv.supplier_videos) = 'array' AND jsonb_array_length(pv.supplier_videos) > 0 THEN pv.supplier_videos END;
    v_mult  := CASE WHEN pv.sale_multiplier > 0 THEN pv.sale_multiplier END;
    v_mq1 := NULLIF(pv.min_qty_1, 0); v_mq2 := NULLIF(pv.min_qty_2, 0); v_mq3 := NULLIF(pv.min_qty_3, 0);
    v_mq4 := NULLIF(pv.min_qty_4, 0); v_mq5 := NULLIF(pv.min_qty_5, 0);
    -- janelas de reposicao: so datas FUTURAS (> hoje) e quantidades >= 0 (chk_pv_next_quantities_nonneg); a quantidade acompanha a data
    v_nd := ARRAY[CASE WHEN pv.next_date_1 > CURRENT_DATE THEN pv.next_date_1 END, CASE WHEN pv.next_date_2 > CURRENT_DATE THEN pv.next_date_2 END,
                  CASE WHEN pv.next_date_3 > CURRENT_DATE THEN pv.next_date_3 END, CASE WHEN pv.next_date_4 > CURRENT_DATE THEN pv.next_date_4 END,
                  CASE WHEN pv.next_date_5 > CURRENT_DATE THEN pv.next_date_5 END, CASE WHEN pv.next_date_6 > CURRENT_DATE THEN pv.next_date_6 END];
    v_nq := ARRAY[CASE WHEN v_nd[1] IS NOT NULL AND pv.next_quantity_1 >= 0 THEN pv.next_quantity_1 END, CASE WHEN v_nd[2] IS NOT NULL AND pv.next_quantity_2 >= 0 THEN pv.next_quantity_2 END,
                  CASE WHEN v_nd[3] IS NOT NULL AND pv.next_quantity_3 >= 0 THEN pv.next_quantity_3 END, CASE WHEN v_nd[4] IS NOT NULL AND pv.next_quantity_4 >= 0 THEN pv.next_quantity_4 END,
                  CASE WHEN v_nd[5] IS NOT NULL AND pv.next_quantity_5 >= 0 THEN pv.next_quantity_5 END, CASE WHEN v_nd[6] IS NOT NULL AND pv.next_quantity_6 >= 0 THEN pv.next_quantity_6 END];

    -- M2 2026-06-11: tamanho entra nos attributes (jsonb_strip_nulls ignora NULL)
    IF v_vid IS NULL THEN
      INSERT INTO public.product_variants (product_id, sku, supplier_sku, name, attributes, color_name, color_code, color_hex, color_id, stock_quantity, is_active, last_sync_at, last_sync_supplier_id,
                                           size_code, size_length_cm, size_width_cm, capacity_ml,
                                           next_quantity_1, next_quantity_2, next_quantity_3, next_quantity_4, next_quantity_5, next_quantity_6, next_date_1, next_date_2, next_date_3, next_date_4, next_date_5, next_date_6)
      VALUES (v_pid, pv.sku, pv.supplier_sku, COALESCE(pv.color_name, pv.sku), v_attrs,
              pv.color_name, pv.color_code, pv.color_hex, pv.color_id,
              COALESCE(pv.stock_quantity,0), COALESCE(pv.is_active,true), now(), p_supplier_id,
              pv.size_code, pv.size_length_cm, pv.size_width_cm, pv.capacity_ml,
              v_nq[1], v_nq[2], v_nq[3], v_nq[4], v_nq[5], v_nq[6], v_nd[1], v_nd[2], v_nd[3], v_nd[4], v_nd[5], v_nd[6])
      ON CONFLICT (sku) DO UPDATE SET
        supplier_sku = EXCLUDED.supplier_sku,
        attributes   = COALESCE(public.product_variants.attributes,'{}'::jsonb) || EXCLUDED.attributes,
        color_name   = COALESCE(EXCLUDED.color_name, public.product_variants.color_name),
        color_code   = COALESCE(EXCLUDED.color_code, public.product_variants.color_code),
        color_hex    = COALESCE(EXCLUDED.color_hex, public.product_variants.color_hex),
        color_id     = COALESCE(EXCLUDED.color_id, public.product_variants.color_id),
        stock_quantity = CASE WHEN public.product_variants.is_active
                              THEN COALESCE(EXCLUDED.stock_quantity, public.product_variants.stock_quantity)
                              ELSE 0 END,
        size_code      = COALESCE(EXCLUDED.size_code, public.product_variants.size_code),
        size_length_cm = COALESCE(EXCLUDED.size_length_cm, public.product_variants.size_length_cm),
        size_width_cm  = COALESCE(EXCLUDED.size_width_cm, public.product_variants.size_width_cm),
        capacity_ml    = COALESCE(EXCLUDED.capacity_ml, public.product_variants.capacity_ml),
        next_date_1 = COALESCE(v_nd[1], public.product_variants.next_date_1),
        next_quantity_1 = CASE WHEN v_nd[1] IS NULL THEN public.product_variants.next_quantity_1
                                 WHEN v_nq[1] IS NOT NULL THEN v_nq[1]
                                 WHEN public.product_variants.next_date_1 IS NOT DISTINCT FROM v_nd[1] THEN public.product_variants.next_quantity_1 END,
        next_date_2 = COALESCE(v_nd[2], public.product_variants.next_date_2),
        next_quantity_2 = CASE WHEN v_nd[2] IS NULL THEN public.product_variants.next_quantity_2
                                 WHEN v_nq[2] IS NOT NULL THEN v_nq[2]
                                 WHEN public.product_variants.next_date_2 IS NOT DISTINCT FROM v_nd[2] THEN public.product_variants.next_quantity_2 END,
        next_date_3 = COALESCE(v_nd[3], public.product_variants.next_date_3),
        next_quantity_3 = CASE WHEN v_nd[3] IS NULL THEN public.product_variants.next_quantity_3
                                 WHEN v_nq[3] IS NOT NULL THEN v_nq[3]
                                 WHEN public.product_variants.next_date_3 IS NOT DISTINCT FROM v_nd[3] THEN public.product_variants.next_quantity_3 END,
        next_date_4 = COALESCE(v_nd[4], public.product_variants.next_date_4),
        next_quantity_4 = CASE WHEN v_nd[4] IS NULL THEN public.product_variants.next_quantity_4
                                 WHEN v_nq[4] IS NOT NULL THEN v_nq[4]
                                 WHEN public.product_variants.next_date_4 IS NOT DISTINCT FROM v_nd[4] THEN public.product_variants.next_quantity_4 END,
        next_date_5 = COALESCE(v_nd[5], public.product_variants.next_date_5),
        next_quantity_5 = CASE WHEN v_nd[5] IS NULL THEN public.product_variants.next_quantity_5
                                 WHEN v_nq[5] IS NOT NULL THEN v_nq[5]
                                 WHEN public.product_variants.next_date_5 IS NOT DISTINCT FROM v_nd[5] THEN public.product_variants.next_quantity_5 END,
        next_date_6 = COALESCE(v_nd[6], public.product_variants.next_date_6),
        next_quantity_6 = CASE WHEN v_nd[6] IS NULL THEN public.product_variants.next_quantity_6
                                 WHEN v_nq[6] IS NOT NULL THEN v_nq[6]
                                 WHEN public.product_variants.next_date_6 IS NOT DISTINCT FROM v_nd[6] THEN public.product_variants.next_quantity_6 END,
        last_sync_at = now(), last_sync_supplier_id = EXCLUDED.last_sync_supplier_id
      RETURNING id INTO v_vid;
    ELSE
      UPDATE public.product_variants SET
        attributes = COALESCE(attributes,'{}'::jsonb) || v_attrs,
        color_name=COALESCE(pv.color_name,color_name), color_code=COALESCE(pv.color_code,color_code),
        color_hex=COALESCE(pv.color_hex,color_hex), color_id=COALESCE(pv.color_id,color_id),
        stock_quantity = CASE WHEN is_active THEN COALESCE(pv.stock_quantity, stock_quantity) ELSE 0 END,
        size_code=COALESCE(pv.size_code,size_code),
        size_length_cm=COALESCE(pv.size_length_cm,size_length_cm),
        size_width_cm=COALESCE(pv.size_width_cm,size_width_cm),
        capacity_ml=COALESCE(pv.capacity_ml,capacity_ml),
        next_date_1 = COALESCE(v_nd[1], product_variants.next_date_1),
        next_quantity_1 = CASE WHEN v_nd[1] IS NULL THEN product_variants.next_quantity_1
                                 WHEN v_nq[1] IS NOT NULL THEN v_nq[1]
                                 WHEN product_variants.next_date_1 IS NOT DISTINCT FROM v_nd[1] THEN product_variants.next_quantity_1 END,
        next_date_2 = COALESCE(v_nd[2], product_variants.next_date_2),
        next_quantity_2 = CASE WHEN v_nd[2] IS NULL THEN product_variants.next_quantity_2
                                 WHEN v_nq[2] IS NOT NULL THEN v_nq[2]
                                 WHEN product_variants.next_date_2 IS NOT DISTINCT FROM v_nd[2] THEN product_variants.next_quantity_2 END,
        next_date_3 = COALESCE(v_nd[3], product_variants.next_date_3),
        next_quantity_3 = CASE WHEN v_nd[3] IS NULL THEN product_variants.next_quantity_3
                                 WHEN v_nq[3] IS NOT NULL THEN v_nq[3]
                                 WHEN product_variants.next_date_3 IS NOT DISTINCT FROM v_nd[3] THEN product_variants.next_quantity_3 END,
        next_date_4 = COALESCE(v_nd[4], product_variants.next_date_4),
        next_quantity_4 = CASE WHEN v_nd[4] IS NULL THEN product_variants.next_quantity_4
                                 WHEN v_nq[4] IS NOT NULL THEN v_nq[4]
                                 WHEN product_variants.next_date_4 IS NOT DISTINCT FROM v_nd[4] THEN product_variants.next_quantity_4 END,
        next_date_5 = COALESCE(v_nd[5], product_variants.next_date_5),
        next_quantity_5 = CASE WHEN v_nd[5] IS NULL THEN product_variants.next_quantity_5
                                 WHEN v_nq[5] IS NOT NULL THEN v_nq[5]
                                 WHEN product_variants.next_date_5 IS NOT DISTINCT FROM v_nd[5] THEN product_variants.next_quantity_5 END,
        next_date_6 = COALESCE(v_nd[6], product_variants.next_date_6),
        next_quantity_6 = CASE WHEN v_nd[6] IS NULL THEN product_variants.next_quantity_6
                                 WHEN v_nq[6] IS NOT NULL THEN v_nq[6]
                                 WHEN product_variants.next_date_6 IS NOT DISTINCT FROM v_nd[6] THEN product_variants.next_quantity_6 END,
        last_sync_at=now(), last_sync_supplier_id=p_supplier_id
      WHERE id=v_vid;
    END IF;

    -- 1.1 (Medallion): a fonte de custo nasce SEMPRE (antes so com custo > 0 e as variantes sem custo ficavam sem VSS). Custo 0 vira NULL
    -- (chk_vss_cost_price_not_zero aceita NULL, nao 0). organization_id e NOT NULL na VSS: produto sem organizacao nao ganha VSS.
    IF v_org IS NOT NULL THEN
      INSERT INTO public.variant_supplier_sources (organization_id, variant_id, supplier_id, cost_price, supplier_sku, supplier_color_code, supplier_color_name, is_active, source, last_synced_at,
                                                   quantity, supplier_thumbnail, supplier_images, supplier_videos, sale_multiplier, cost_price_2,
                                                   min_qty_1, min_qty_2, min_qty_3, min_qty_4, min_qty_5,
                                                   next_quantity_1, next_quantity_2, next_quantity_3, next_quantity_4, next_quantity_5, next_quantity_6, next_date_1, next_date_2, next_date_3, next_date_4, next_date_5, next_date_6)
      VALUES (v_org, v_vid, p_supplier_id, v_cost, pv.supplier_sku, pv.color_code, pv.color_name, true, 'silver', now(),
              -- fonte NOVA: quantidade inicial = estoque que a variante ja tem no Ouro (so se nao ha outra fonte ativa); evita zerar o
              -- cache de estoque do produto no gatilho da VSS. Nunca le o estoque da Prata. Em conflito (fonte existente) nao e usada.
              CASE WHEN EXISTS (SELECT 1 FROM public.variant_supplier_sources o WHERE o.variant_id = v_vid AND o.is_active)
                   THEN 0 ELSE COALESCE((SELECT x.stock_quantity FROM public.product_variants x WHERE x.id = v_vid), 0) END,
              v_thumb, COALESCE(v_imgs, '[]'::jsonb), COALESCE(v_vids, '[]'::jsonb), COALESCE(v_mult, 1), v_cp2,
              v_mq1, v_mq2, v_mq3, v_mq4, v_mq5,
              v_nq[1], v_nq[2], v_nq[3], v_nq[4], v_nq[5], v_nq[6], v_nd[1], v_nd[2], v_nd[3], v_nd[4], v_nd[5], v_nd[6])
      ON CONFLICT (variant_id, supplier_id) DO UPDATE SET
        cost_price          = COALESCE(v_cost, variant_supplier_sources.cost_price),
        supplier_sku        = COALESCE(EXCLUDED.supplier_sku, variant_supplier_sources.supplier_sku),
        supplier_color_code = COALESCE(EXCLUDED.supplier_color_code, variant_supplier_sources.supplier_color_code),
        supplier_color_name = COALESCE(EXCLUDED.supplier_color_name, variant_supplier_sources.supplier_color_name),
        is_active           = EXCLUDED.is_active,
        source              = EXCLUDED.source,
        last_synced_at      = EXCLUDED.last_synced_at,
        supplier_thumbnail  = COALESCE(v_thumb, variant_supplier_sources.supplier_thumbnail),
        supplier_images     = COALESCE(v_imgs, variant_supplier_sources.supplier_images),
        supplier_videos     = COALESCE(v_vids, variant_supplier_sources.supplier_videos),
        sale_multiplier     = COALESCE(v_mult, variant_supplier_sources.sale_multiplier),
        cost_price_2        = COALESCE(v_cp2, variant_supplier_sources.cost_price_2),
        min_qty_1           = COALESCE(v_mq1, variant_supplier_sources.min_qty_1),
        min_qty_2           = COALESCE(v_mq2, variant_supplier_sources.min_qty_2),
        min_qty_3           = COALESCE(v_mq3, variant_supplier_sources.min_qty_3),
        min_qty_4           = COALESCE(v_mq4, variant_supplier_sources.min_qty_4),
        min_qty_5           = COALESCE(v_mq5, variant_supplier_sources.min_qty_5),
        next_date_1 = COALESCE(v_nd[1], variant_supplier_sources.next_date_1),
        next_quantity_1 = CASE WHEN v_nd[1] IS NULL THEN variant_supplier_sources.next_quantity_1
                                 WHEN v_nq[1] IS NOT NULL THEN v_nq[1]
                                 WHEN variant_supplier_sources.next_date_1 IS NOT DISTINCT FROM v_nd[1] THEN variant_supplier_sources.next_quantity_1 END,
        next_date_2 = COALESCE(v_nd[2], variant_supplier_sources.next_date_2),
        next_quantity_2 = CASE WHEN v_nd[2] IS NULL THEN variant_supplier_sources.next_quantity_2
                                 WHEN v_nq[2] IS NOT NULL THEN v_nq[2]
                                 WHEN variant_supplier_sources.next_date_2 IS NOT DISTINCT FROM v_nd[2] THEN variant_supplier_sources.next_quantity_2 END,
        next_date_3 = COALESCE(v_nd[3], variant_supplier_sources.next_date_3),
        next_quantity_3 = CASE WHEN v_nd[3] IS NULL THEN variant_supplier_sources.next_quantity_3
                                 WHEN v_nq[3] IS NOT NULL THEN v_nq[3]
                                 WHEN variant_supplier_sources.next_date_3 IS NOT DISTINCT FROM v_nd[3] THEN variant_supplier_sources.next_quantity_3 END,
        next_date_4 = COALESCE(v_nd[4], variant_supplier_sources.next_date_4),
        next_quantity_4 = CASE WHEN v_nd[4] IS NULL THEN variant_supplier_sources.next_quantity_4
                                 WHEN v_nq[4] IS NOT NULL THEN v_nq[4]
                                 WHEN variant_supplier_sources.next_date_4 IS NOT DISTINCT FROM v_nd[4] THEN variant_supplier_sources.next_quantity_4 END,
        next_date_5 = COALESCE(v_nd[5], variant_supplier_sources.next_date_5),
        next_quantity_5 = CASE WHEN v_nd[5] IS NULL THEN variant_supplier_sources.next_quantity_5
                                 WHEN v_nq[5] IS NOT NULL THEN v_nq[5]
                                 WHEN variant_supplier_sources.next_date_5 IS NOT DISTINCT FROM v_nd[5] THEN variant_supplier_sources.next_quantity_5 END,
        next_date_6 = COALESCE(v_nd[6], variant_supplier_sources.next_date_6),
        next_quantity_6 = CASE WHEN v_nd[6] IS NULL THEN variant_supplier_sources.next_quantity_6
                                 WHEN v_nq[6] IS NOT NULL THEN v_nq[6]
                                 WHEN variant_supplier_sources.next_date_6 IS NOT DISTINCT FROM v_nd[6] THEN variant_supplier_sources.next_quantity_6 END;
    END IF;

    UPDATE public.produtos_padronizacao_variantes SET status='promoted', variant_id=v_vid, updated_at=now() WHERE id=pv.id;

    -- 3-fases: raw concluída ao chegar no Gold. FIX: limpa process_errors
    -- (promoção bem-sucedida supera erro anterior; respeita chk_spr_no_processed_with_errors).
    IF pv.raw_id IS NOT NULL THEN
      UPDATE public.supplier_products_raw
         SET status='processed', processed_at=now(), product_id=v_pid, variant_id=v_vid,
             process_errors=NULL
       WHERE id=pv.raw_id AND status <> 'processed';
    END IF;

    v_count := v_count + 1;
  END LOOP;
  RETURN jsonb_build_object('success',true,'product_id',v_pid,'variantes_promovidas',v_count,
                            'colisoes_sku',v_colisoes,'amostra_colisoes',v_col_amostra);
END;
$function$;

DO $acl$
DECLARE v_dif text;
BEGIN
  SELECT 'dono/acl/config/secdef mudou' INTO v_dif
    FROM _pvp_acl_antes a, pg_proc p
   WHERE p.oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure
     AND (pg_get_userbyid(p.proowner) IS DISTINCT FROM a.dono OR p.proacl::text IS DISTINCT FROM a.acl
          OR p.proconfig::text IS DISTINCT FROM a.config OR p.prosecdef IS DISTINCT FROM a.secdef
          OR p.provolatile IS DISTINCT FROM a.volat OR p.proisstrict IS DISTINCT FROM a.strict
          OR p.prorettype::regtype::text IS DISTINCT FROM a.ret);
  IF v_dif IS NOT NULL THEN
    RAISE EXCEPTION '1.1: %', v_dif;
  END IF;
  IF md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) <> '6c85c3952bc9113663dbe85149488ace' THEN
    RAISE EXCEPTION 'pós-check 1.1: md5 de fn_promote_variants_of_parent não é o esperado (6c85c3952bc9113663dbe85149488ace) depois do CREATE OR REPLACE';
  END IF;
END
$acl$;
DROP TABLE pg_temp._pvp_acl_antes;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Backup do que o backfill vai tocar (R3c: dado alterado guarda o estado antigo). RLS + GRANT + POLICY na mesma migration.
-- ---------------------------------------------------------------------------------------------------------------
-- soft-delete-exempt: cópia de segurança das linhas da VSS antes do backfill, só para o rollback (append-only, sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_pvp_vss_20261213 (LIKE public.variant_supplier_sources INCLUDING DEFAULTS,
  bkp_op text NOT NULL, bkp_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS _bkp_pvp_vss_20261213_id_uq ON public._bkp_pvp_vss_20261213 (id);
ALTER TABLE public._bkp_pvp_vss_20261213 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_pvp_vss_20261213 FROM PUBLIC;
DO $acl__bkp_pvp_vss_20261213$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_pvp_vss_20261213 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_pvp_vss_20261213 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_pvp_vss_20261213 TO service_role;
    DROP POLICY IF EXISTS _bkp_pvp_vss_20261213_service_select ON public._bkp_pvp_vss_20261213;
    CREATE POLICY _bkp_pvp_vss_20261213_service_select ON public._bkp_pvp_vss_20261213 FOR SELECT TO service_role USING (true);
  END IF;
END
$acl__bkp_pvp_vss_20261213$;

-- soft-delete-exempt: cópia de segurança das janelas de reposição de product_variants antes do backfill, só para o rollback (append-only)
CREATE TABLE IF NOT EXISTS public._bkp_pvp_pv_20261213 (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL,
  next_quantity_1 integer,
  next_quantity_2 integer,
  next_quantity_3 integer,
  next_quantity_4 integer,
  next_quantity_5 integer,
  next_quantity_6 integer,
  next_date_1 date,
  next_date_2 date,
  next_date_3 date,
  next_date_4 date,
  next_date_5 date,
  next_date_6 date,
  next_entry_date date,
  next_entry_quantity integer,
  bkp_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_pvp_pv_20261213 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_pvp_pv_20261213 FROM PUBLIC;
DO $acl__bkp_pvp_pv_20261213$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_pvp_pv_20261213 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_pvp_pv_20261213 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_pvp_pv_20261213 TO service_role;
    DROP POLICY IF EXISTS _bkp_pvp_pv_20261213_service_select ON public._bkp_pvp_pv_20261213;
    CREATE POLICY _bkp_pvp_pv_20261213_service_select ON public._bkp_pvp_pv_20261213 FOR SELECT TO service_role USING (true);
  END IF;
END
$acl__bkp_pvp_pv_20261213$;

-- soft-delete-exempt: cópia de segurança de products.color_swatches antes do rebuild, só para o rollback (append-only)
CREATE TABLE IF NOT EXISTS public._bkp_pvp_products_20261213 (
  id uuid PRIMARY KEY,
  color_swatches jsonb,
  bkp_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_pvp_products_20261213 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_pvp_products_20261213 FROM PUBLIC;
DO $acl__bkp_pvp_products_20261213$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_pvp_products_20261213 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_pvp_products_20261213 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_pvp_products_20261213 TO service_role;
    DROP POLICY IF EXISTS _bkp_pvp_products_20261213_service_select ON public._bkp_pvp_products_20261213;
    CREATE POLICY _bkp_pvp_products_20261213_service_select ON public._bkp_pvp_products_20261213 FOR SELECT TO service_role USING (true);
  END IF;
END
$acl__bkp_pvp_products_20261213$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Backfill set-based e idempotente (só preenche lacuna; nunca sobrescreve dado válido; nunca apaga linha)
-- ---------------------------------------------------------------------------------------------------------------
DO $backfill$
DECLARE
  v_prev_src  text := current_setting('app.write_source', true);
  v_prev_bulk text := current_setting('app.bulk_import_mode', true);
  v_vss_novas int := 0; v_vss_alt int := 0; v_pv_alt int := 0; v_sw int := 0;
BEGIN
  PERFORM set_config('app.write_source', 'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);
  DROP TABLE IF EXISTS pg_temp._pvp_alvo, pg_temp._pvp_vss_novo, pg_temp._pvp_vss_mudar, pg_temp._pvp_pv_mudar, pg_temp._pvp_sw;

  -- 4.1 Alvo: última linha promovida da Prata por (variante, fornecedor); só variante que pertence ao produto-pai certo
  -- (SKU de outro produto = colisão, fica de fora). Mesmos saneamentos da função.
  CREATE TEMP TABLE _pvp_alvo ON COMMIT DROP AS
  SELECT DISTINCT ON (x.variant_id, x.supplier_id) x.*
    FROM (
      SELECT ppv.variant_id, ppv.supplier_id, ppv.updated_at AS upd, p.organization_id AS org, p.id AS product_id,
             pvv.is_active AS pv_ativa, pvv.stock_quantity AS pv_estoque,
             ppv.supplier_sku, ppv.color_code, ppv.color_name,
             CASE WHEN ppv.cost_price > 0 AND ppv.cost_price <= 999999.9999 THEN ppv.cost_price END AS cost,
             CASE WHEN ppv.cost_price_2 > 0 AND ppv.cost_price_2 <= 999999.9999 THEN ppv.cost_price_2 END AS cp2,
             CASE WHEN length(ppv.supplier_thumbnail) <= 500 THEN NULLIF(btrim(ppv.supplier_thumbnail), '') END AS thumb,
             CASE WHEN jsonb_typeof(ppv.supplier_images) = 'array' AND jsonb_array_length(ppv.supplier_images) > 0 THEN ppv.supplier_images END AS imgs,
             CASE WHEN jsonb_typeof(ppv.supplier_videos) = 'array' AND jsonb_array_length(ppv.supplier_videos) > 0 THEN ppv.supplier_videos END AS vids,
             CASE WHEN ppv.sale_multiplier > 0 THEN ppv.sale_multiplier END AS mult,
             NULLIF(ppv.min_qty_1, 0) AS mq1, NULLIF(ppv.min_qty_2, 0) AS mq2, NULLIF(ppv.min_qty_3, 0) AS mq3,
             NULLIF(ppv.min_qty_4, 0) AS mq4, NULLIF(ppv.min_qty_5, 0) AS mq5,
             CASE WHEN ppv.next_date_1 > CURRENT_DATE THEN ppv.next_date_1 END AS d1,
         CASE WHEN ppv.next_date_2 > CURRENT_DATE THEN ppv.next_date_2 END AS d2,
         CASE WHEN ppv.next_date_3 > CURRENT_DATE THEN ppv.next_date_3 END AS d3,
         CASE WHEN ppv.next_date_4 > CURRENT_DATE THEN ppv.next_date_4 END AS d4,
         CASE WHEN ppv.next_date_5 > CURRENT_DATE THEN ppv.next_date_5 END AS d5,
         CASE WHEN ppv.next_date_6 > CURRENT_DATE THEN ppv.next_date_6 END AS d6,
             CASE WHEN ppv.next_date_1 > CURRENT_DATE AND ppv.next_quantity_1 >= 0 THEN ppv.next_quantity_1 END AS q1,
         CASE WHEN ppv.next_date_2 > CURRENT_DATE AND ppv.next_quantity_2 >= 0 THEN ppv.next_quantity_2 END AS q2,
         CASE WHEN ppv.next_date_3 > CURRENT_DATE AND ppv.next_quantity_3 >= 0 THEN ppv.next_quantity_3 END AS q3,
         CASE WHEN ppv.next_date_4 > CURRENT_DATE AND ppv.next_quantity_4 >= 0 THEN ppv.next_quantity_4 END AS q4,
         CASE WHEN ppv.next_date_5 > CURRENT_DATE AND ppv.next_quantity_5 >= 0 THEN ppv.next_quantity_5 END AS q5,
         CASE WHEN ppv.next_date_6 > CURRENT_DATE AND ppv.next_quantity_6 >= 0 THEN ppv.next_quantity_6 END AS q6
        FROM public.produtos_padronizacao_variantes ppv
        JOIN public.product_variants pvv ON pvv.id = ppv.variant_id
        JOIN public.products p ON p.id = pvv.product_id
                              AND p.supplier_id = ppv.supplier_id AND p.supplier_reference = ppv.parent_reference
       WHERE ppv.status = 'promoted' AND ppv.variant_id IS NOT NULL
    ) x
   ORDER BY x.variant_id, x.supplier_id, x.upd DESC;

  -- 4.2 VSS que não existe: nasce (is_active acompanha a variante; quantity = estoque atual do Ouro se não há outra fonte ativa)
  WITH ins AS (
    INSERT INTO public.variant_supplier_sources (organization_id, variant_id, supplier_id, cost_price, supplier_sku, supplier_color_code, supplier_color_name,
                                                 is_active, source, last_synced_at, quantity, supplier_thumbnail, supplier_images, supplier_videos,
                                                 sale_multiplier, cost_price_2, min_qty_1, min_qty_2, min_qty_3, min_qty_4, min_qty_5,
                                                 next_quantity_1, next_quantity_2, next_quantity_3, next_quantity_4, next_quantity_5, next_quantity_6, next_date_1, next_date_2, next_date_3, next_date_4, next_date_5, next_date_6)
    SELECT a.org, a.variant_id, a.supplier_id, a.cost, a.supplier_sku, a.color_code, a.color_name,
           a.pv_ativa, 'silver', now(),
           CASE WHEN EXISTS (SELECT 1 FROM public.variant_supplier_sources o WHERE o.variant_id = a.variant_id AND o.is_active)
                THEN 0 ELSE COALESCE(a.pv_estoque, 0) END,
           a.thumb, COALESCE(a.imgs, '[]'::jsonb), COALESCE(a.vids, '[]'::jsonb), COALESCE(a.mult, 1), a.cp2,
           a.mq1, a.mq2, a.mq3, a.mq4, a.mq5,
           a.q1, a.q2, a.q3, a.q4, a.q5, a.q6, a.d1, a.d2, a.d3, a.d4, a.d5, a.d6
      FROM _pvp_alvo a
     WHERE a.org IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources v WHERE v.variant_id = a.variant_id AND v.supplier_id = a.supplier_id)
    ON CONFLICT DO NOTHING
    RETURNING *
  )
  INSERT INTO public._bkp_pvp_vss_20261213 SELECT ins.*, 'insert', now() FROM ins ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_vss_novas = ROW_COUNT;

  -- 4.3 VSS existente: valor novo = COALESCE(atual, Prata); só entram linhas em que algo muda
  CREATE TEMP TABLE _pvp_vss_novo ON COMMIT DROP AS
  SELECT v.id,
         COALESCE(v.cost_price, a.cost) AS cost_price,
         COALESCE(v.supplier_thumbnail, a.thumb) AS supplier_thumbnail,
         CASE WHEN jsonb_typeof(v.supplier_images) = 'array' AND jsonb_array_length(v.supplier_images) > 0 THEN v.supplier_images ELSE COALESCE(a.imgs, v.supplier_images) END AS supplier_images,
         CASE WHEN jsonb_typeof(v.supplier_videos) = 'array' AND jsonb_array_length(v.supplier_videos) > 0 THEN v.supplier_videos ELSE COALESCE(a.vids, v.supplier_videos) END AS supplier_videos,
         CASE WHEN v.sale_multiplier IS NULL OR v.sale_multiplier = 1 THEN COALESCE(a.mult, v.sale_multiplier) ELSE v.sale_multiplier END AS sale_multiplier,
         COALESCE(v.cost_price_2, a.cp2) AS cost_price_2,
         COALESCE(v.min_qty_1, a.mq1) AS min_qty_1,
         COALESCE(v.min_qty_2, a.mq2) AS min_qty_2,
         COALESCE(v.min_qty_3, a.mq3) AS min_qty_3,
         COALESCE(v.min_qty_4, a.mq4) AS min_qty_4,
         COALESCE(v.min_qty_5, a.mq5) AS min_qty_5,
         COALESCE(v.next_date_1, a.d1) AS next_date_1,
         CASE WHEN v.next_date_1 IS NULL AND a.d1 IS NOT NULL THEN a.q1 ELSE v.next_quantity_1 END AS next_quantity_1,
         COALESCE(v.next_date_2, a.d2) AS next_date_2,
         CASE WHEN v.next_date_2 IS NULL AND a.d2 IS NOT NULL THEN a.q2 ELSE v.next_quantity_2 END AS next_quantity_2,
         COALESCE(v.next_date_3, a.d3) AS next_date_3,
         CASE WHEN v.next_date_3 IS NULL AND a.d3 IS NOT NULL THEN a.q3 ELSE v.next_quantity_3 END AS next_quantity_3,
         COALESCE(v.next_date_4, a.d4) AS next_date_4,
         CASE WHEN v.next_date_4 IS NULL AND a.d4 IS NOT NULL THEN a.q4 ELSE v.next_quantity_4 END AS next_quantity_4,
         COALESCE(v.next_date_5, a.d5) AS next_date_5,
         CASE WHEN v.next_date_5 IS NULL AND a.d5 IS NOT NULL THEN a.q5 ELSE v.next_quantity_5 END AS next_quantity_5,
         COALESCE(v.next_date_6, a.d6) AS next_date_6,
         CASE WHEN v.next_date_6 IS NULL AND a.d6 IS NOT NULL THEN a.q6 ELSE v.next_quantity_6 END AS next_quantity_6
    FROM public.variant_supplier_sources v
    JOIN _pvp_alvo a ON a.variant_id = v.variant_id AND a.supplier_id = v.supplier_id;

  CREATE TEMP TABLE _pvp_vss_mudar ON COMMIT DROP AS
  SELECT n.*
    FROM _pvp_vss_novo n
    JOIN public.variant_supplier_sources v ON v.id = n.id
   WHERE n.cost_price IS DISTINCT FROM v.cost_price
        OR n.supplier_thumbnail IS DISTINCT FROM v.supplier_thumbnail
        OR n.supplier_images IS DISTINCT FROM v.supplier_images
        OR n.supplier_videos IS DISTINCT FROM v.supplier_videos
        OR n.sale_multiplier IS DISTINCT FROM v.sale_multiplier
        OR n.cost_price_2 IS DISTINCT FROM v.cost_price_2
        OR n.min_qty_1 IS DISTINCT FROM v.min_qty_1
        OR n.min_qty_2 IS DISTINCT FROM v.min_qty_2
        OR n.min_qty_3 IS DISTINCT FROM v.min_qty_3
        OR n.min_qty_4 IS DISTINCT FROM v.min_qty_4
        OR n.min_qty_5 IS DISTINCT FROM v.min_qty_5
        OR n.next_date_1 IS DISTINCT FROM v.next_date_1
        OR n.next_quantity_1 IS DISTINCT FROM v.next_quantity_1
        OR n.next_date_2 IS DISTINCT FROM v.next_date_2
        OR n.next_quantity_2 IS DISTINCT FROM v.next_quantity_2
        OR n.next_date_3 IS DISTINCT FROM v.next_date_3
        OR n.next_quantity_3 IS DISTINCT FROM v.next_quantity_3
        OR n.next_date_4 IS DISTINCT FROM v.next_date_4
        OR n.next_quantity_4 IS DISTINCT FROM v.next_quantity_4
        OR n.next_date_5 IS DISTINCT FROM v.next_date_5
        OR n.next_quantity_5 IS DISTINCT FROM v.next_quantity_5
        OR n.next_date_6 IS DISTINCT FROM v.next_date_6
        OR n.next_quantity_6 IS DISTINCT FROM v.next_quantity_6;

  INSERT INTO public._bkp_pvp_vss_20261213
  SELECT v.*, 'update', now() FROM public.variant_supplier_sources v JOIN _pvp_vss_mudar m ON m.id = v.id
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.variant_supplier_sources v
     SET cost_price = m.cost_price,
           supplier_thumbnail = m.supplier_thumbnail,
           supplier_images = m.supplier_images,
           supplier_videos = m.supplier_videos,
           sale_multiplier = m.sale_multiplier,
           cost_price_2 = m.cost_price_2,
           min_qty_1 = m.min_qty_1,
           min_qty_2 = m.min_qty_2,
           min_qty_3 = m.min_qty_3,
           min_qty_4 = m.min_qty_4,
           min_qty_5 = m.min_qty_5,
           next_date_1 = m.next_date_1,
           next_quantity_1 = m.next_quantity_1,
           next_date_2 = m.next_date_2,
           next_quantity_2 = m.next_quantity_2,
           next_date_3 = m.next_date_3,
           next_quantity_3 = m.next_quantity_3,
           next_date_4 = m.next_date_4,
           next_quantity_4 = m.next_quantity_4,
           next_date_5 = m.next_date_5,
           next_quantity_5 = m.next_quantity_5,
           next_date_6 = m.next_date_6,
           next_quantity_6 = m.next_quantity_6
    FROM _pvp_vss_mudar m
   WHERE v.id = m.id;
  GET DIAGNOSTICS v_vss_alt = ROW_COUNT;

  -- 4.4 product_variants ativas: janela futura da Prata entra onde a data está NULL (par data+quantidade). trg_zzz_sync_next_entry_cols deriva next_entry_*.
  CREATE TEMP TABLE _pvp_pv_mudar ON COMMIT DROP AS
  SELECT pv.id, pv.product_id,
         COALESCE(pv.next_date_1, a.d1) AS next_date_1,
         CASE WHEN pv.next_date_1 IS NULL AND a.d1 IS NOT NULL THEN a.q1 ELSE pv.next_quantity_1 END AS next_quantity_1,
         COALESCE(pv.next_date_2, a.d2) AS next_date_2,
         CASE WHEN pv.next_date_2 IS NULL AND a.d2 IS NOT NULL THEN a.q2 ELSE pv.next_quantity_2 END AS next_quantity_2,
         COALESCE(pv.next_date_3, a.d3) AS next_date_3,
         CASE WHEN pv.next_date_3 IS NULL AND a.d3 IS NOT NULL THEN a.q3 ELSE pv.next_quantity_3 END AS next_quantity_3,
         COALESCE(pv.next_date_4, a.d4) AS next_date_4,
         CASE WHEN pv.next_date_4 IS NULL AND a.d4 IS NOT NULL THEN a.q4 ELSE pv.next_quantity_4 END AS next_quantity_4,
         COALESCE(pv.next_date_5, a.d5) AS next_date_5,
         CASE WHEN pv.next_date_5 IS NULL AND a.d5 IS NOT NULL THEN a.q5 ELSE pv.next_quantity_5 END AS next_quantity_5,
         COALESCE(pv.next_date_6, a.d6) AS next_date_6,
         CASE WHEN pv.next_date_6 IS NULL AND a.d6 IS NOT NULL THEN a.q6 ELSE pv.next_quantity_6 END AS next_quantity_6
    FROM public.product_variants pv
    JOIN (SELECT DISTINCT ON (variant_id) * FROM _pvp_alvo ORDER BY variant_id, upd DESC) a ON a.variant_id = pv.id
   WHERE pv.is_active
     AND ((pv.next_date_1 IS NULL AND a.d1 IS NOT NULL)
        OR (pv.next_date_2 IS NULL AND a.d2 IS NOT NULL)
        OR (pv.next_date_3 IS NULL AND a.d3 IS NOT NULL)
        OR (pv.next_date_4 IS NULL AND a.d4 IS NOT NULL)
        OR (pv.next_date_5 IS NULL AND a.d5 IS NOT NULL)
        OR (pv.next_date_6 IS NULL AND a.d6 IS NOT NULL));

  INSERT INTO public._bkp_pvp_pv_20261213 (id, product_id, next_quantity_1, next_quantity_2, next_quantity_3, next_quantity_4, next_quantity_5, next_quantity_6, next_date_1, next_date_2, next_date_3, next_date_4, next_date_5, next_date_6, next_entry_date, next_entry_quantity)
  SELECT pv.id, pv.product_id, pv.next_quantity_1, pv.next_quantity_2, pv.next_quantity_3, pv.next_quantity_4, pv.next_quantity_5, pv.next_quantity_6, pv.next_date_1, pv.next_date_2, pv.next_date_3, pv.next_date_4, pv.next_date_5, pv.next_date_6, pv.next_entry_date, pv.next_entry_quantity
    FROM public.product_variants pv JOIN _pvp_pv_mudar m ON m.id = pv.id
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.product_variants pv
     SET next_quantity_1 = m.next_quantity_1,
           next_quantity_2 = m.next_quantity_2,
           next_quantity_3 = m.next_quantity_3,
           next_quantity_4 = m.next_quantity_4,
           next_quantity_5 = m.next_quantity_5,
           next_quantity_6 = m.next_quantity_6,
           next_date_1 = m.next_date_1,
           next_date_2 = m.next_date_2,
           next_date_3 = m.next_date_3,
           next_date_4 = m.next_date_4,
           next_date_5 = m.next_date_5,
           next_date_6 = m.next_date_6
    FROM _pvp_pv_mudar m
   WHERE pv.id = m.id;
  GET DIAGNOSTICS v_pv_alt = ROW_COUNT;

  -- 4.5 color_swatches só dos produtos tocados. fn_rebuild_color_swatches RETORNA jsonb (PERFORM não grava) e, com app.bulk_import_mode,
  -- o gatilho por variante não roda: o UPDATE é explícito, e só onde o valor muda.
  CREATE TEMP TABLE _pvp_sw ON COMMIT DROP AS
  SELECT p.id, s.sw
    FROM public.products p
    JOIN (SELECT x.id, public.fn_rebuild_color_swatches(x.id) AS sw
            FROM (SELECT DISTINCT product_id AS id FROM _pvp_pv_mudar) x) s ON s.id = p.id
   WHERE p.color_swatches IS DISTINCT FROM s.sw;

  INSERT INTO public._bkp_pvp_products_20261213 (id, color_swatches)
  SELECT p.id, p.color_swatches FROM public.products p JOIN _pvp_sw s ON s.id = p.id
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.products p SET color_swatches = s.sw FROM _pvp_sw s WHERE p.id = s.id;
  GET DIAGNOSTICS v_sw = ROW_COUNT;

  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);
  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);
  RAISE NOTICE '1.1 backfill: vss_novas=%, vss_alteradas=%, product_variants_alteradas=%, swatches_reconstruidos=%',
    v_vss_novas, v_vss_alt, v_pv_alt, v_sw;
END
$backfill$;
