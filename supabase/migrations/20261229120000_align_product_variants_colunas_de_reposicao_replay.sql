-- Rollback: supabase/rollbacks/20261229120000_rollback.sql
--
-- ============================================================
-- REPLAY FIX: colunas de reposicao (next_*) de public.product_variants
-- ============================================================
-- Diagnostico (2026-12-29):
--   * public.product_variants nasceu em 20250103080000_complete_schema.sql
--     sem as colunas next_quantity_1..6 / next_date_1..6.
--   * As migrations seguintes so criam os slots 4..6
--     (20260617230500_estoque_sanitize_restock_dates_trigger.sql:10-15). Os slots
--     1..3 nunca nasceram de migration: as 4 referencias a eles estao em
--     20260605223326_silver_widen_padronizacao_optionb.sql, mas dentro de
--     `ALTER TABLE public.produtos_padronizacao_variantes` (tabela Silver), nao em
--     product_variants.
--   * Em producao as colunas existem
--     (docs/db/BACKUP_SCHEMA_ONLY_2026-12-29.sql:92058-92069). Foram aplicadas
--     out-of-band (docs/db/POLITICA_DDL.md).
--   * A cadeia seguinte depende delas:
--       - analytics.mv_product_cards (20260512000000_bootstrap_missing_application_schemas.sql:1099-1130)
--       - constraint chk_pv_next_quantities_nonneg (20260626152341_harden_product_variants_stock_nonneg.sql:11)
--       - fn_product_replenishment_stats / vw_product_availability
--   * Efeito: o replay em banco limpo abortava com
--     `column pv.next_date_1 does not exist` (SQLSTATE 42703) no statement 73, e
--     TODO Supabase Preview de PR falhava com esse erro.
-- Tipos abaixo repetem a definicao de producao. Em producao e no-op.
-- O rollback NAO derruba as colunas: em producao elas sao anteriores a esta
-- migration e varias funcoes/constraints dependem delas.

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS next_quantity_1 integer,
  ADD COLUMN IF NOT EXISTS next_date_1     date,
  ADD COLUMN IF NOT EXISTS next_quantity_2 integer,
  ADD COLUMN IF NOT EXISTS next_date_2     date,
  ADD COLUMN IF NOT EXISTS next_quantity_3 integer,
  ADD COLUMN IF NOT EXISTS next_date_3     date;

COMMENT ON COLUMN public.product_variants.next_date_1 IS
  'Data prevista da 1a janela de reposicao informada pelo fornecedor. Aplicada out-of-band em producao; recriada aqui para que a cadeia de migrations construa o schema real.';
COMMENT ON COLUMN public.product_variants.next_quantity_1 IS
  'Quantidade prevista da 1a janela de reposicao (acompanha next_date_1). Aplicada out-of-band em producao; recriada aqui para o replay.';
