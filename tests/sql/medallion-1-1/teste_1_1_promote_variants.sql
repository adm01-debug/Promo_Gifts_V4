-- Teste do Bloco 1.1 Medallion (20261220191000): fn_promote_variants_of_parent.
-- Roda em Postgres 17 DESCARTAVEL (baseline 20261210160000 + migrations com versão posterior, sem a 20261220191000) como papel `postgres`
-- (não superusuário, como no Supabase). Tudo dentro de UMA transação que termina em ROLLBACK: nada fica gravado.
--
--   docker exec -i <container> psql -U postgres -h 127.0.0.1 -d postgres -v ON_ERROR_STOP=1 \
--     -v mig=/tmp/20261220191000.sql -v rb=/tmp/20261220191000_rollback.sql -f /tmp/teste_1_1_promote_variants.sql
--
-- Saída: uma linha NOTICE `PASS|FAIL <id> <detalhe>`; no fim, exceção se houver FAIL. Nunca rode contra produção.
\set ON_ERROR_STOP on
\if :{?mig} \else \set mig /tmp/20261220191000.sql \endif
\if :{?rb} \else \set rb /tmp/20261220191000_rollback.sql \endif

BEGIN;
SELECT set_config('app.write_source', 'pipeline', true);

CREATE TEMP TABLE _res (id text, ok boolean, detalhe text);
CREATE FUNCTION pg_temp.t(p_id text, p_ok boolean, p_det text DEFAULT '') RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  INSERT INTO _res VALUES (p_id, COALESCE(p_ok, false), p_det);
  RAISE NOTICE '% % %', CASE WHEN COALESCE(p_ok, false) THEN 'PASS' ELSE 'FAIL' END, p_id, p_det;
END $f$;

-- Estado observável (sem updated_at/last_*): um hash por tabela, separados por '#'
CREATE FUNCTION pg_temp.estado() RETURNS text LANGUAGE sql AS $f$
  SELECT md5(COALESCE((SELECT string_agg((to_jsonb(v) - 'updated_at')::text, '|' ORDER BY v.id) FROM public.variant_supplier_sources v
                        WHERE v.supplier_id = '00000000-0000-0000-0000-0000000000b1'), '')) || '#' ||
         md5(COALESCE((SELECT string_agg((to_jsonb(p) - 'updated_at' - 'last_sync_at')::text, '|' ORDER BY p.id) FROM public.product_variants p
                        WHERE p.product_id IN ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000d3')), '')) || '#' ||
         md5(COALESCE((SELECT string_agg(pr.id::text || coalesce(pr.color_swatches::text,''), '|' ORDER BY pr.id) FROM public.products pr
                        WHERE pr.supplier_id = '00000000-0000-0000-0000-0000000000b1'), ''))
$f$;

-- Estado "original": igual ao estado(), sem as VSS que o backfill CRIOU (o rollback não as remove: nada de DELETE em dado de produto)
CREATE FUNCTION pg_temp.estado_orig() RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text;
BEGIN
  SELECT md5(COALESCE((SELECT string_agg((to_jsonb(v) - 'updated_at')::text, '|' ORDER BY v.id) FROM public.variant_supplier_sources v
                        WHERE v.supplier_id = '00000000-0000-0000-0000-0000000000b1'
                          AND v.id NOT IN (SELECT b.id FROM public._bkp_pvp_vss_20261213 b WHERE b.bkp_op = 'insert')), '')) || '#' || split_part(pg_temp.estado(), '#', 2) || '#' || split_part(pg_temp.estado(), '#', 3)
    INTO r;
  RETURN r;
END $f$;

-- ---------------------------------------------------------------- fixture
INSERT INTO public.organizations (id, name, slug) VALUES ('00000000-0000-0000-0000-0000000000a1', 'ZZ Org 1.1', 'zz-org-1-1');
INSERT INTO public.suppliers (id, name, code) VALUES ('00000000-0000-0000-0000-0000000000b1', 'ZZ Fornecedor 1.1', 'ZZ11');
INSERT INTO public.suppliers (id, name, code) VALUES ('00000000-0000-0000-0000-0000000000b2', 'ZZ Fornecedor 1.1 B', 'ZZ12');
INSERT INTO public.categories (id, name, slug, organization_id) VALUES ('00000000-0000-0000-0000-0000000000c1', 'ZZ Cat 1.1', 'zz-cat-1-1', '00000000-0000-0000-0000-0000000000a1');
-- produto A (pai PA), produto B (pai PB; dono do SKU da colisão), produto N (pai PN, sem organization_id)
INSERT INTO public.products (id, name, sku, category_id, supplier_id, sku_promo, supplier_reference, organization_id) VALUES
 ('00000000-0000-0000-0000-0000000000d1', 'ZZ Produto A', 'ZZ-A', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'ZZPA', 'PA', '00000000-0000-0000-0000-0000000000a1'),
 ('00000000-0000-0000-0000-0000000000d2', 'ZZ Produto B', 'ZZ-B', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'ZZPB', 'PB', '00000000-0000-0000-0000-0000000000a1');
INSERT INTO public.products (id, name, sku, category_id, supplier_id, sku_promo, supplier_reference, organization_id) VALUES
 ('00000000-0000-0000-0000-0000000000d3', 'ZZ Produto N', 'ZZ-N', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'ZZPN', 'PN', NULL);
UPDATE public.products SET organization_id = NULL WHERE id = '00000000-0000-0000-0000-0000000000d3';

-- uma cor canônica para exercitar color_swatches
INSERT INTO public.color_groups (id, organization_id, name, slug) VALUES ('00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000a1', 'ZZ Grupo', 'zz-grupo-1-1');
INSERT INTO public.color_variations (id, organization_id, group_id, color_group_id, name, slug, hex_code)
  VALUES ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000c9', 'ZZ Azul', 'zz-azul-1-1', '#0000FF');

-- variantes que já estão no Ouro (como a função ANTIGA as deixou)
INSERT INTO public.product_variants (id, product_id, sku, supplier_sku, name, attributes, stock_quantity, is_active) VALUES
 ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000000d1', 'ZZ-A-1', 'S-A-1', 'ZZ A 1', '{}', 10, true),
 ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-0000000000d1', 'ZZ-A-2', 'S-A-2', 'ZZ A 2', '{}', 7,  true),
 ('00000000-0000-0000-0000-00000000e0b1', '00000000-0000-0000-0000-0000000000d2', 'ZZ-B-1', 'S-B-1', 'ZZ B 1', '{}', 3,  true),
 ('00000000-0000-0000-0000-00000000e0c1', '00000000-0000-0000-0000-0000000000d3', 'ZZ-N-1', 'S-N-1', 'ZZ N 1', '{}', 2,  true),
 ('00000000-0000-0000-0000-00000000e0a3', '00000000-0000-0000-0000-0000000000d1', 'ZZ-A-9', 'S-A-9', 'ZZ A 9', '{}', 4,  true);
-- A-1 tem cor e o swatch do produto A está velho (vazio): o backfill, que mexe nas janelas de A-1, reconstrói o swatch SÓ dos produtos tocados
UPDATE public.product_variants SET color_id = '00000000-0000-0000-0000-0000000000ca', color_name = 'ZZ Azul', color_hex = '#0000FF' WHERE id = '00000000-0000-0000-0000-00000000e001';
UPDATE public.products SET color_swatches = '[]'::jsonb WHERE id IN ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2');
-- VSS pré-existente de A-1 (custo 5, SEM thumbnail/faixas) e de A-9 (já com thumbnail e imagens válidas que a Prata não tem)
INSERT INTO public.variant_supplier_sources (organization_id, variant_id, supplier_id, cost_price, supplier_sku, is_active, source, quantity, supplier_thumbnail, supplier_images) VALUES
 ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000000b1', 5.0000, 'S-A-1', true, 'silver', 10, NULL, '[]'),
 ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000e0a3', '00000000-0000-0000-0000-0000000000b1', 9.0000, 'S-A-9', true, 'silver', 4, 'http://antigo/9.jpg', '["x1","x2"]');
-- raws (Bronze) para registrar erro
INSERT INTO public.supplier_products_raw (id, supplier_id, supplier_reference, raw_data, content_hash, status) VALUES
 ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000000b1', 'RAW-A-3', '{"a":1}', 'h-a3', 'pending'),
 ('00000000-0000-0000-0000-0000000f0002', '00000000-0000-0000-0000-0000000000b1', 'RAW-B-1', '{"a":2}', 'h-b1', 'pending');

-- Prata
INSERT INTO public.produtos_padronizacao_variantes
  (id, raw_id, supplier_id, parent_reference, variant_reference, sku, supplier_sku, color_name, stock_quantity, cost_price, cost_price_2,
   min_qty_1, min_qty_2, sale_multiplier, supplier_thumbnail, supplier_images, supplier_videos,
   next_quantity_1, next_date_1, next_quantity_2, next_date_2, next_quantity_3, next_date_3, status, variant_id) VALUES
 -- P1: promovida, A-1 (VSS existe e está pobre)
 ('00000000-0000-0000-0000-0000000a0001', NULL, '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA1', 'ZZ-A-1', 'S-A-1', 'Azul', 999, 5.0, 4.5,
   10, 0, 12, 'http://t/1.jpg', '["i1","i2"]', '["v1"]',
   100, CURRENT_DATE + 10, 50, CURRENT_DATE - 3, 30, CURRENT_DATE + 20, 'promoted', '00000000-0000-0000-0000-00000000e001'),
 -- P2: promovida, A-2 (SEM VSS, custo 0), com dados opcionais
 ('00000000-0000-0000-0000-0000000a0002', NULL, '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA2', 'ZZ-A-2', 'S-A-2', 'Verde', 999, 0, NULL,
   25, NULL, NULL, 'http://t/2.jpg', '[]', NULL,
   NULL, NULL, 8, CURRENT_DATE + 5, NULL, NULL, 'promoted', '00000000-0000-0000-0000-00000000e002'),
 -- P6: promovida mas aponta para a variante do produto B (colisão antiga): o backfill NÃO pode tocar a VSS de B-1
 ('00000000-0000-0000-0000-0000000a0006', NULL, '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA6', 'ZZ-B-1', 'S-B-1', 'Preto', 1, 3.0, NULL,
   99, NULL, NULL, 'http://t/6.jpg', '["z"]', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'promoted', '00000000-0000-0000-0000-00000000e0b1'),
 -- P7: promovida, produto N (sem organization_id): não ganha VSS
 ('00000000-0000-0000-0000-0000000a0007', NULL, '00000000-0000-0000-0000-0000000000b1', 'PN', 'VN1', 'ZZ-N-1', 'S-N-1', 'Cinza', 2, 2.0, NULL,
   5, NULL, NULL, 'http://t/7.jpg', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'promoted', '00000000-0000-0000-0000-00000000e0c1'),
 -- P8: promovida, A-9 (VSS tem thumbnail/imagens bons; a Prata manda thumbnail vazio e imagens [])
 ('00000000-0000-0000-0000-0000000a0008', NULL, '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA9', 'ZZ-A-9', 'S-A-9', 'Rosa', 4, 9.0, NULL,
   NULL, NULL, NULL, NULL, '[]', '[]', NULL, NULL, NULL, NULL, NULL, NULL, 'promoted', '00000000-0000-0000-0000-00000000e0a3');
-- standardized (a função nova promove): A-3 nova (custo 7, tudo preenchido), A-5 nova com custo 0, e a COLISÃO (SKU ZZ-B-1 já é do produto B)
INSERT INTO public.produtos_padronizacao_variantes
  (id, raw_id, supplier_id, parent_reference, variant_reference, sku, supplier_sku, color_name, stock_quantity, cost_price, cost_price_2,
   min_qty_1, min_qty_2, min_qty_3, min_qty_4, min_qty_5, sale_multiplier, supplier_thumbnail, supplier_images, supplier_videos,
   next_quantity_1, next_date_1, next_quantity_2, next_date_2, next_quantity_3, next_date_3, next_quantity_4, next_date_4, next_quantity_5, next_date_5, next_quantity_6, next_date_6, status) VALUES
 ('00000000-0000-0000-0000-0000000a0003', '00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA3', 'ZZ-A-3', 'S-A-3', 'Vermelho', 33, 7.0, 6.5,
   10, 20, 30, 40, 50, 6, 'http://t/3.jpg', '["a","b","c"]', '["vv"]',
   1, CURRENT_DATE + 1, 2, CURRENT_DATE + 2, 3, CURRENT_DATE + 3, 4, CURRENT_DATE + 4, 5, CURRENT_DATE + 5, 6, CURRENT_DATE + 6, 'standardized'),
 ('00000000-0000-0000-0000-0000000a0005', NULL, '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA5', 'ZZ-A-5', 'S-A-5', 'Branco', 0, 0, NULL,
   NULL, NULL, NULL, NULL, NULL, NULL, 'http://t/5.jpg', NULL, NULL,
   NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'standardized'),
 ('00000000-0000-0000-0000-0000000a0004', '00000000-0000-0000-0000-0000000f0002', '00000000-0000-0000-0000-0000000000b1', 'PA', 'VA4', 'ZZ-B-1', 'S-B-1', 'Preto', 3, 3.0, NULL,
   1, NULL, NULL, NULL, NULL, NULL, 'http://t/4.jpg', NULL, NULL,
   NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'standardized');

SAVEPOINT s_fix;

-- ============================================================================================ 0. estado ANTES (função antiga)
SELECT pg_temp.t('0.1', md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) = 'f00869f0b5dc1a265805483aa877101e', 'corpo reconstruído = md5 da trava de deriva');
SELECT pg_temp.t('0.2', (SELECT count(*) FROM pg_proc WHERE proname = 'fn_promote_variants_of_parent') = 1, 'uma única assinatura');

-- Comportamento antigo (demonstração): colisão atualiza a variante alheia e cria VSS dela; A-3 chega sem os 7 campos; A-5 sem VSS
SAVEPOINT s_antigo;
SELECT public.fn_promote_variants_of_parent('00000000-0000-0000-0000-0000000000b1', 'PA') AS ret_antigo \gset
SELECT pg_temp.t('0.3', EXISTS (SELECT 1 FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e0b1'),
                 'ANTIGA: a variante do produto B ganhou fonte de custo do fornecedor via colisão (bug confirmado)');
SELECT pg_temp.t('0.4', (SELECT supplier_thumbnail IS NULL AND min_qty_1 IS NULL AND cost_price_2 IS NULL AND next_date_1 IS NULL
                          FROM public.variant_supplier_sources WHERE variant_id = (SELECT id FROM public.product_variants WHERE sku = 'ZZ-A-3')),
                 'ANTIGA: A-3 promovida sem thumbnail/min_qty/cost_price_2/next_date (campos perdidos)');
SELECT pg_temp.t('0.5', NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources WHERE variant_id = (SELECT id FROM public.product_variants WHERE sku = 'ZZ-A-5')),
                 'ANTIGA: A-5 (custo 0) ficou sem VSS');
ROLLBACK TO SAVEPOINT s_antigo;
RELEASE SAVEPOINT s_antigo;

-- Por que não propagar a exceção: process_pending_batches (laço de órfãs, sem BEGIN/EXCEPTION) cairia inteiro
SAVEPOINT s_exc;
CREATE OR REPLACE FUNCTION public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text) RETURNS jsonb
  LANGUAGE plpgsql SET search_path TO 'public', 'extensions' AS $f$ BEGIN RAISE EXCEPTION 'sku_colisao_entre_produtos'; END $f$;
UPDATE public.supplier_products_raw SET status = 'processed', processed_at = now() WHERE supplier_id = '00000000-0000-0000-0000-0000000000b1';  -- sem raw pendente: o fornecedor cai no laço de órfãs
DO $x$
DECLARE v_err text := NULL;
BEGIN
  BEGIN
    PERFORM * FROM public.process_pending_batches();
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  PERFORM pg_temp.t('0.6', v_err = 'sku_colisao_entre_produtos', 'process_pending_batches ABORTA se a função levantar exceção (erro=' || COALESCE(v_err, 'nenhum') || ')');
END $x$;
ROLLBACK TO SAVEPOINT s_exc;
RELEASE SAVEPOINT s_exc;

-- ============================================================================================ 1. migration (corpo + backfill)
CREATE TEMP TABLE _s0 AS SELECT pg_temp.estado() AS h, (SELECT proacl::text FROM pg_proc WHERE oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure) AS acl,
  (SELECT proconfig::text FROM pg_proc WHERE oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure) AS cfg;

\i :mig

SELECT pg_temp.t('1.1', md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) = '6c85c3952bc9113663dbe85149488ace', 'md5 pós-migration');
SELECT pg_temp.t('1.2', (SELECT proacl::text FROM pg_proc WHERE oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure) = (SELECT acl FROM _s0)
                    AND (SELECT proconfig::text FROM pg_proc WHERE oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure) = (SELECT cfg FROM _s0), 'ACL e proconfig inalterados');
SELECT pg_temp.t('1.3', NOT has_function_privilege('anon', 'public.fn_promote_variants_of_parent(uuid,text)', 'EXECUTE')
                    AND NOT has_function_privilege('authenticated', 'public.fn_promote_variants_of_parent(uuid,text)', 'EXECUTE'), 'anon/authenticated sem EXECUTE (0.4 preservado)');

-- backfill: A-1 preenchido (lacuna) e sem sobrescrever o custo
SELECT pg_temp.t('1.4', (SELECT supplier_thumbnail = 'http://t/1.jpg' AND min_qty_1 = 10 AND min_qty_2 IS NULL AND cost_price_2 = 4.5 AND sale_multiplier = 12
                                AND supplier_images = '["i1","i2"]' AND supplier_videos = '["v1"]' AND cost_price = 5
                          FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e001'),
                 'backfill: thumbnail, min_qty_1, cost_price_2, sale_multiplier, images, videos preenchidos; min_qty 0 ignorado; custo mantido');
SELECT pg_temp.t('1.5', (SELECT next_date_1 = CURRENT_DATE + 10 AND next_quantity_1 = 100 AND next_date_2 IS NULL AND next_quantity_2 IS NULL
                                AND next_date_3 = CURRENT_DATE + 20 AND next_quantity_3 = 30
                          FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e001'),
                 'backfill VSS: janelas futuras com quantidade; janela vencida (-3 dias) NÃO entra');
SELECT pg_temp.t('1.6', (SELECT next_date_1 = CURRENT_DATE + 10 AND next_quantity_1 = 100 AND next_entry_date = CURRENT_DATE + 10 AND next_entry_quantity = 100
                                AND next_date_2 IS NULL AND stock_quantity = 10
                          FROM public.product_variants WHERE id = '00000000-0000-0000-0000-00000000e001'),
                 'backfill product_variants: janelas futuras, next_entry_* sincronizado pelo gatilho, estoque NÃO mexido (10, não 999)');
-- A-2: VSS criada com custo NULL (custo 0), quantity = estoque atual do Ouro (7), janela 2
SELECT pg_temp.t('1.7', (SELECT cost_price IS NULL AND quantity = 7 AND supplier_thumbnail = 'http://t/2.jpg' AND min_qty_1 = 25 AND supplier_images = '[]'
                                AND sale_multiplier = 1 AND next_date_2 = CURRENT_DATE + 5 AND next_quantity_2 = 8 AND is_active AND source = 'silver'
                          FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e002'),
                 'backfill: variante sem VSS ganhou VSS (custo NULL, quantity=estoque do Ouro, campos da Prata)');
-- A-9: dado válido da VSS não é apagado
SELECT pg_temp.t('1.8', (SELECT supplier_thumbnail = 'http://antigo/9.jpg' AND supplier_images = '["x1","x2"]' AND cost_price = 9
                          FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e0a3'),
                 'backfill: thumbnail e imagens válidas da VSS não foram apagadas por thumbnail/[] vazios da Prata');
-- colisão antiga e produto sem organização
SELECT pg_temp.t('1.9', NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e0b1'),
                 'backfill não cria VSS para variante de OUTRO produto (colisão fica de fora)');
SELECT pg_temp.t('1.10', NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e0c1'),
                 'backfill não cria VSS para produto sem organization_id (NOT NULL na VSS)');
-- backups
SELECT pg_temp.t('1.11', (SELECT count(*) FROM public._bkp_pvp_vss_20261213 WHERE bkp_op = 'update') = 1
                     AND (SELECT count(*) FROM public._bkp_pvp_vss_20261213 WHERE bkp_op = 'insert') = 1
                     AND (SELECT count(*) FROM public._bkp_pvp_pv_20261213) = 2,
                 'backup: 1 VSS atualizada, 1 VSS criada, 2 variantes com janela (A-1 e A-2)');
SELECT pg_temp.t('1.12', (SELECT thumb IS NULL FROM (SELECT supplier_thumbnail AS thumb FROM public._bkp_pvp_vss_20261213 WHERE variant_id = '00000000-0000-0000-0000-00000000e001') b),
                 'backup guarda a imagem ANTIGA da VSS (thumbnail NULL)');
SELECT pg_temp.t('1.14', (SELECT jsonb_array_length(color_swatches) = 1 FROM public.products WHERE id = '00000000-0000-0000-0000-0000000000d1')
                     AND (SELECT color_swatches = '[]'::jsonb FROM public.products WHERE id = '00000000-0000-0000-0000-0000000000d2')
                     AND (SELECT count(*) FROM public._bkp_pvp_products_20261213) = 1,
                 'color_swatches reconstruído só no produto tocado (A); B segue como estava; backup do swatch antigo guardado');
SELECT pg_temp.t('1.13', (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public._bkp_pvp_vss_20261213'::regclass, 'public._bkp_pvp_pv_20261213'::regclass, 'public._bkp_pvp_products_20261213'::regclass))
                     AND NOT has_table_privilege('anon', 'public._bkp_pvp_vss_20261213', 'SELECT') AND NOT has_table_privilege('authenticated', 'public._bkp_pvp_vss_20261213', 'SELECT')
                     AND has_table_privilege('service_role', 'public._bkp_pvp_vss_20261213', 'SELECT')
                     AND (SELECT count(*) FROM pg_policies WHERE tablename = '_bkp_pvp_vss_20261213') = 1,
                 'tabelas de backup: RLS ligado, só service_role lê, 1 policy');

-- 2ª execução = 0 mudanças (função, dados e backups)
CREATE TEMP TABLE _s1 AS SELECT pg_temp.estado() AS h, (SELECT count(*) FROM public._bkp_pvp_vss_20261213) AS n1, (SELECT count(*) FROM public._bkp_pvp_pv_20261213) AS n2,
  (SELECT count(*) FROM public._bkp_pvp_products_20261213) AS n3,
  (SELECT string_agg(updated_at::text, '|' ORDER BY id) FROM public.variant_supplier_sources) AS upd_vss;
\i :mig
SELECT pg_temp.t('2.1', (SELECT h FROM _s1) = pg_temp.estado(), '2ª execução: estado idêntico (VSS, product_variants, swatches)');
SELECT pg_temp.t('2.2', (SELECT n1 = (SELECT count(*) FROM public._bkp_pvp_vss_20261213) AND n2 = (SELECT count(*) FROM public._bkp_pvp_pv_20261213)
                                AND n3 = (SELECT count(*) FROM public._bkp_pvp_products_20261213) FROM _s1), '2ª execução: nenhum backup novo');
SELECT pg_temp.t('2.3', (SELECT upd_vss FROM _s1) IS NOT DISTINCT FROM (SELECT string_agg(updated_at::text, '|' ORDER BY id) FROM public.variant_supplier_sources), '2ª execução: nenhum UPDATE na VSS (updated_at igual)');
SELECT pg_temp.t('2.4', md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) = '6c85c3952bc9113663dbe85149488ace', '2ª execução: função com o mesmo md5');

-- ============================================================================================ 2. rollback devolve tudo
\i :rb
SELECT pg_temp.t('3.1', md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) = 'f00869f0b5dc1a265805483aa877101e', 'rollback: md5 da função volta ao corpo anterior');
SELECT pg_temp.t('3.2', (SELECT proacl::text FROM pg_proc WHERE oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure) = (SELECT acl FROM _s0)
                    AND (SELECT proconfig::text FROM pg_proc WHERE oid = 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure) = (SELECT cfg FROM _s0), 'rollback: ACL e proconfig idênticos');
-- "Rollback idêntico" = função/ACL/proconfig idênticos + linhas ATUALIZADAS devolvidas; as VSS criadas pelo backfill PERMANECEM
SELECT pg_temp.t('3.3', pg_temp.estado_orig() = (SELECT h FROM _s0), 'rollback: VSS pré-existentes, product_variants e swatches idênticos ao estado antes da migration (hashes ' || pg_temp.estado_orig() || ' x ' || (SELECT h FROM _s0) || ')');
SELECT pg_temp.t('3.4', (SELECT count(*) FROM public._bkp_pvp_vss_20261213) = 2 AND (SELECT count(*) FROM public._bkp_pvp_pv_20261213) = 2 AND (SELECT count(*) FROM public._bkp_pvp_products_20261213) = 1,
                 'rollback: tabelas de backup preservadas');
SELECT pg_temp.t('3.5', (SELECT count(*) FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e002') = 1
                    AND (SELECT count(*) FROM public._bkp_pvp_vss_20261213 b JOIN public.variant_supplier_sources v ON v.id = b.id WHERE b.bkp_op = 'insert') = 1,
                 'rollback: a VSS criada pelo backfill (A-2) PERMANECE (nada de DELETE), uma só, e a consulta do cabeçalho do rollback a lista');
CREATE TEMP TABLE _s2 AS SELECT pg_temp.estado() AS h, (SELECT count(*) FROM public.variant_supplier_sources) AS n_vss;

-- rollback 2x: nada muda
\i :rb
SELECT pg_temp.t('3.6', md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) = 'f00869f0b5dc1a265805483aa877101e'
                    AND (SELECT h FROM _s2) = pg_temp.estado() AND (SELECT n_vss FROM _s2) = (SELECT count(*) FROM public.variant_supplier_sources)
                    AND pg_temp.estado_orig() = (SELECT h FROM _s0),
                 'rollback 2x: função, VSS (inclusive a criada), product_variants e swatches sem mudança');

-- ============================================================================================ 3. função nova (a migration volta a valer)
\i :mig
SELECT pg_temp.t('3.7', (SELECT h FROM _s1) = pg_temp.estado()
                    AND (SELECT count(*) FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e002') = 1
                    AND (SELECT n_vss FROM _s2) = (SELECT count(*) FROM public.variant_supplier_sources)
                    AND (SELECT n1 = (SELECT count(*) FROM public._bkp_pvp_vss_20261213) AND n2 = (SELECT count(*) FROM public._bkp_pvp_pv_20261213)
                                AND n3 = (SELECT count(*) FROM public._bkp_pvp_products_20261213) FROM _s1)
                    AND md5(pg_get_functiondef('public.fn_promote_variants_of_parent(uuid,text)'::regprocedure)) = '6c85c3952bc9113663dbe85149488ace',
                 'reaplicar após rollback: mesmo estado da 1ª aplicação, sem VSS duplicada e sem backup novo');
SAVEPOINT s_novo;
SELECT public.fn_promote_variants_of_parent('00000000-0000-0000-0000-0000000000b1', 'PA') AS ret \gset
SELECT pg_temp.t('4.1', (:'ret'::jsonb->>'success')::boolean AND (:'ret'::jsonb->>'colisoes_sku')::int = 1 AND (:'ret'::jsonb->>'variantes_promovidas')::int = 2,
                 'retorno: success=true, 2 variantes promovidas (A-3 e A-5), 1 colisão: ' || :'ret');
-- colisão: variante do produto B intocada e sem VSS; erro registrado no raw; Prata continua standardized
SELECT pg_temp.t('4.2', (SELECT product_id = '00000000-0000-0000-0000-0000000000d2' AND supplier_sku = 'S-B-1' FROM public.product_variants WHERE sku = 'ZZ-B-1')
                    AND NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e0b1')
                    AND (SELECT status::text FROM public.produtos_padronizacao_variantes WHERE id = '00000000-0000-0000-0000-0000000a0004') = 'standardized',
                 'colisão: variante do produto B intocada, sem VSS, Prata segue standardized');
SELECT pg_temp.t('4.3', (SELECT process_errors->>'erro' = 'sku_colisao_entre_produtos' AND process_errors->>'sku' = 'ZZ-B-1' AND status::text = 'failed' AND attempts = 1
                          FROM public.supplier_products_raw WHERE id = '00000000-0000-0000-0000-0000000f0002'),
                 'colisão: erro sku_colisao_entre_produtos gravado em supplier_products_raw.process_errors (raw vira failed, tentativa 1, pelo gatilho existente)');
-- A-3: promovida com os campos todos (VSS e PV)
SELECT pg_temp.t('4.4', (SELECT cost_price = 7 AND supplier_thumbnail = 'http://t/3.jpg' AND supplier_images = '["a","b","c"]' AND supplier_videos = '["vv"]'
                                AND sale_multiplier = 6 AND cost_price_2 = 6.5 AND min_qty_1 = 10 AND min_qty_2 = 20 AND min_qty_3 = 30 AND min_qty_4 = 40 AND min_qty_5 = 50
                                AND next_date_1 = CURRENT_DATE + 1 AND next_quantity_1 = 1 AND next_date_6 = CURRENT_DATE + 6 AND next_quantity_6 = 6
                                AND quantity = 33
                          FROM public.variant_supplier_sources WHERE variant_id = (SELECT id FROM public.product_variants WHERE sku = 'ZZ-A-3')),
                 'A-3: VSS com thumbnail, imagens, vídeos, multiplicador, cost_price_2, min_qty_1..5, janelas 1..6 e quantity = estoque inicial do Ouro');
SELECT pg_temp.t('4.5', (SELECT next_date_1 = CURRENT_DATE + 1 AND next_quantity_1 = 1 AND next_date_6 = CURRENT_DATE + 6 AND next_quantity_6 = 6 AND next_entry_date = CURRENT_DATE + 1 AND stock_quantity = 33
                          FROM public.product_variants WHERE sku = 'ZZ-A-3'), 'A-3: product_variants com janelas 1..6 e next_entry_* pelo gatilho');
-- A-5: custo 0 -> VSS nasce com custo NULL (a função antiga não criava)
SELECT pg_temp.t('4.6', (SELECT cost_price IS NULL AND supplier_thumbnail = 'http://t/5.jpg' AND supplier_images = '[]' AND sale_multiplier = 1
                          FROM public.variant_supplier_sources WHERE variant_id = (SELECT id FROM public.product_variants WHERE sku = 'ZZ-A-5')),
                 'A-5 (custo 0): VSS criada com custo NULL (chk_vss_cost_price_not_zero respeitada)');
-- 2ª execução: tudo promoted, nada novo; sem colisão pendente além da A-4
SELECT public.fn_promote_variants_of_parent('00000000-0000-0000-0000-0000000000b1', 'PA') AS ret2 \gset
SELECT pg_temp.t('4.7', (:'ret2'::jsonb->>'variantes_promovidas')::int = 0 AND (:'ret2'::jsonb->>'colisoes_sku')::int = 1
                    AND (SELECT attempts = 1 FROM public.supplier_products_raw WHERE id = '00000000-0000-0000-0000-0000000f0002'), '2ª chamada da função: 0 variantes novas, colisão registrada sem regravar o raw (attempts continua 1): ' || :'ret2');
-- COALESCE: Prata sem dado novo não apaga o Ouro. A-9 volta para standardized com thumbnail/imagens vazios
UPDATE public.produtos_padronizacao_variantes SET status = 'standardized', cost_price = 0, min_qty_1 = NULL, cost_price_2 = 0, sale_multiplier = NULL,
       supplier_thumbnail = NULL, supplier_images = '[]', supplier_videos = NULL WHERE id = '00000000-0000-0000-0000-0000000a0008';
SELECT public.fn_promote_variants_of_parent('00000000-0000-0000-0000-0000000000b1', 'PA') AS ret3 \gset
SELECT pg_temp.t('4.8', (SELECT cost_price = 9 AND supplier_thumbnail = 'http://antigo/9.jpg' AND supplier_images = '["x1","x2"]' FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e0a3'),
                 'COALESCE: custo 0, thumbnail NULL e imagens [] da Prata não apagam o Ouro (custo 9, thumbnail e imagens preservados)');
-- janela: Prata sem data futura não limpa a do Ouro; data futura nova substitui o par inteiro
UPDATE public.produtos_padronizacao_variantes SET status = 'standardized', next_date_1 = CURRENT_DATE - 1, next_quantity_1 = 55,
       next_date_3 = CURRENT_DATE + 40, next_quantity_3 = NULL WHERE id = '00000000-0000-0000-0000-0000000a0001';
SELECT public.fn_promote_variants_of_parent('00000000-0000-0000-0000-0000000000b1', 'PA') AS ret4 \gset
SELECT pg_temp.t('4.9', (SELECT next_date_1 = CURRENT_DATE + 10 AND next_quantity_1 = 100 AND next_date_3 = CURRENT_DATE + 40 AND next_quantity_3 IS NULL
                          FROM public.variant_supplier_sources WHERE variant_id = '00000000-0000-0000-0000-00000000e001'),
                 'janelas: data vencida da Prata não limpa a do Ouro; data futura nova substitui o par (data nova com quantidade nula não herda a quantidade da data antiga)');
SELECT pg_temp.t('4.10', (SELECT stock_quantity = 999 FROM public.product_variants WHERE id = '00000000-0000-0000-0000-00000000e001'),
                 'estoque da variante segue a regra ANTIGA da função (COALESCE(Prata, Ouro)): esta migration não mudou essa linha');
-- o cron não cai: process_pending_batches roda com a colisão ainda pendente (laço de órfãs; raws já processados, sem erro)
UPDATE public.supplier_products_raw SET process_errors = NULL WHERE supplier_id = '00000000-0000-0000-0000-0000000000b1';
UPDATE public.supplier_products_raw SET status = 'processed', processed_at = now() WHERE supplier_id = '00000000-0000-0000-0000-0000000000b1';
DO $x$
DECLARE v_err text := NULL; v_n int := 0;
BEGIN
  BEGIN
    SELECT count(*) INTO v_n FROM public.process_pending_batches();
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  PERFORM pg_temp.t('4.11', v_err IS NULL, 'process_pending_batches conclui com a colisão pendente (linhas=' || v_n || ', erro=' || COALESCE(v_err, 'nenhum') || ')');
END $x$;
ROLLBACK TO SAVEPOINT s_novo;
RELEASE SAVEPOINT s_novo;

-- ============================================================================================ fim
DO $x$
DECLARE v_fail int; v_pass int;
BEGIN
  SELECT count(*) FILTER (WHERE NOT ok), count(*) FILTER (WHERE ok) INTO v_fail, v_pass FROM _res;
  RAISE NOTICE 'RESULTADO: % PASS, % FAIL', v_pass, v_fail;
  IF v_fail > 0 THEN RAISE EXCEPTION 'FALHAS: %', (SELECT string_agg(id, ',') FROM _res WHERE NOT ok); END IF;
END $x$;
ROLLBACK;
