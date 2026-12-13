-- 20261220190000 — Medallion 1.3: DDL aditiva (colunas nulas, sem DROP, sem DEFAULT, sem dado alterado)
--
-- PLANO: PLANO-EXECUCAO-MEDALLION-OPCAO-A-v3.3, seção 0.A (mapa de DDL nova) e Bloco 1.3 ("uma única migration de DDL
-- aditiva ... antes de qualquer função"). As funções do bloco estão na 20261220190001.
--
-- O QUE ENTRA (só o que a seção 0.A libera sem condição e que ainda NÃO existe no estado reconstruído = baseline 20261210160000
-- + migrations da main):
--   public.produtos_padronizacao_variantes : stock_main_warehouse integer, stock_other_warehouses integer, stock_reliability text
--   public.variant_supplier_sources        : stock_reliability text, supplier_product_id text
--
-- O QUE JÁ EXISTE (não recriado):
--   stock_synced_at em produtos_padronizacao_variantes e em variant_supplier_sources (vieram das 20261220100000 e 20261220130000,
--   `ADD COLUMN IF NOT EXISTS`); stock_main_warehouse e stock_other_warehouses em variant_supplier_sources (baseline, NOT NULL DEFAULT 0);
--   diameter_cm, circumference_cm, pvc_free e is_seasonal em produtos_padronizacao (baseline).
--
-- O QUE FICA DE FORA (propositalmente):
--   * produtos_padronizacao.warranty_text, thickness_cm, supplier_product_url, packing_classification, repacking_classification,
--     is_fragile, tax_reference_state: a seção 0.A só libera "quando o bloco que usa for aprovado"; nenhum bloco desta onda os usa.
--   * is_clearance (duplica products.is_closeout), no_replenishment, products.* novas: proibidos pela seção 0.A.
--   * nenhuma tabela nova -> sem GRANT/RLS/policy novos; tabelas existentes mantêm RLS e grants.
--
-- Metadado apenas (coluna nula sem DEFAULT não reescreve a tabela). lock_timeout curto: se a tabela estiver ocupada, a migration
-- falha limpa em vez de enfileirar um ACCESS EXCLUSIVE na frente do tráfego.
--
-- CONFERÊNCIA ANTES DE APLICAR (somente leitura, em produção):
--   SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'
--      AND table_name IN ('produtos_padronizacao_variantes','variant_supplier_sources')
--      AND column_name IN ('stock_synced_at','stock_main_warehouse','stock_other_warehouses','stock_reliability','supplier_product_id');
--
-- ROLLBACK: supabase/rollbacks/20261220190000_rollback.sql (não remove colunas: ver o arquivo)
-- NÃO APLICAR por supabase db push nem por MCP: somente pelo workflow db-apply-migration.yml, com o dono.

BEGIN;

SET LOCAL lock_timeout = '10s';

ALTER TABLE public.produtos_padronizacao_variantes
  ADD COLUMN IF NOT EXISTS stock_main_warehouse    integer,
  ADD COLUMN IF NOT EXISTS stock_other_warehouses  integer,
  ADD COLUMN IF NOT EXISTS stock_reliability       text;

ALTER TABLE public.variant_supplier_sources
  ADD COLUMN IF NOT EXISTS stock_reliability       text,
  ADD COLUMN IF NOT EXISTS supplier_product_id     text;

COMMENT ON COLUMN public.produtos_padronizacao_variantes.stock_main_warehouse IS
  'Estoque do armazém principal informado pelo fornecedor (Prata). Nulo = fornecedor não informa. Medallion 1.3 / seção 0.A.';
COMMENT ON COLUMN public.produtos_padronizacao_variantes.stock_other_warehouses IS
  'Estoque dos demais armazéns informado pelo fornecedor (Prata). Nulo = fornecedor não informa. Medallion 1.3 / seção 0.A.';
COMMENT ON COLUMN public.produtos_padronizacao_variantes.stock_reliability IS
  'Confiabilidade do estoque declarada pelo fornecedor (texto livre do fornecedor, ex.: "100%"). Nulo = não informada. Medallion 1.3 / seção 0.A.';
COMMENT ON COLUMN public.variant_supplier_sources.stock_reliability IS
  'Confiabilidade do estoque declarada pelo fornecedor (texto livre do fornecedor). Nulo = não informada. Medallion 1.3 / seção 0.A.';
COMMENT ON COLUMN public.variant_supplier_sources.supplier_product_id IS
  'Identificador do produto no fornecedor (texto, como o fornecedor envia). Nulo = não informado. Medallion 1.3 / seção 0.A.';

DO $m13_ddl$
DECLARE
  v_falta text;
BEGIN
  SELECT string_agg(x.t || '.' || x.c, ', ') INTO v_falta
    FROM (VALUES
      ('produtos_padronizacao_variantes','stock_main_warehouse'),
      ('produtos_padronizacao_variantes','stock_other_warehouses'),
      ('produtos_padronizacao_variantes','stock_reliability'),
      ('variant_supplier_sources','stock_reliability'),
      ('variant_supplier_sources','supplier_product_id')
    ) AS x(t, c)
   WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns i
                      WHERE i.table_schema = 'public' AND i.table_name = x.t AND i.column_name = x.c);
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'MEDALLION-1.3: colunas ausentes depois do ADD COLUMN: %', v_falta;
  END IF;
END
$m13_ddl$;

COMMIT;
