import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Estoque XBZ exibido ao cliente (2026-12-05).
 *
 * O dado correto chega e e gravado por `fn_import_stock_xbz` em
 * `stock_data->>'Quantity'` (estoque total do fornecedor). O cron
 * `xbz-stock-sync` (jobid 277) chama `fn_xbz_stock_fast_sync_v3`, que lia
 * `raw_data->>'QuantidadeDisponivel'` — residuo estatico nunca alimentado pela
 * API — e sobrescrevia o estoque correto com ele a cada hora. Medido em
 * 2026-12-05: 9.184 das 11.658 linhas divergiam e 9.046 `variant_supplier_sources`
 * mudariam com a fonte certa.
 *
 * A migration `20261205150000` reaponta a funcao para `stock_data->>'Quantity'`.
 * Este arquivo existe para a regressao nao voltar em silencio: o cron passa
 * verde justamente quando le o campo errado.
 */
const MIG = readFileSync(
  path.resolve(
    import.meta.dirname,
    '../../supabase/migrations/20261205150000_xbz_stock_fast_sync_quantity_field.sql',
  ),
  'utf8',
);

const INICIO_CORPO = MIG.indexOf('AS $fn$');
const CORPO = MIG.slice(INICIO_CORPO, MIG.lastIndexOf('$fn$;') + 5);

describe('fn_xbz_stock_fast_sync_v3 le a fonte correta de estoque', () => {
  it('nao le mais o residuo raw_data.QuantidadeDisponivel', () => {
    expect(CORPO).not.toMatch(/QuantidadeDisponivel/);
  });

  it('le stock_data.Quantity nas duas CTEs', () => {
    const usos = [...CORPO.matchAll(/GREATEST\(\(stock_data->>'Quantity'\)::numeric, 0\)/g)];
    expect(usos).toHaveLength(2);
  });

  it('ignora Quantity nulo em vez de zerar o estoque', () => {
    // `stock_data ? 'Quantity'` e verdadeiro para JSON null; com COALESCE(...,0)
    // o produto valido apareceria esgotado.
    const filtros = [...CORPO.matchAll(/NULLIF\(stock_data->>'Quantity', ''\) IS NOT NULL/g)];
    expect(filtros).toHaveLength(2);
    expect(CORPO).not.toContain("stock_data ? 'Quantity'");
    expect(CORPO).not.toMatch(/COALESCE\(NULLIF\(stock_data->>'Quantity'/);
  });

  it('nao usa QuantityMainWarehouse como estoque (e um unico armazem)', () => {
    expect(CORPO).not.toMatch(/QuantityMainWarehouse/);
  });

  it('mantem stock_main_warehouse alinhado com quantity', () => {
    expect(CORPO).toMatch(/stock_main_warehouse\s*=\s*rv\.qty/);
  });

  it('preserva a fonte de preco existente', () => {
    expect(CORPO).toMatch(/raw_data->>'PrecoVenda'/);
  });

  it('mantem a assinatura e o hardening da funcao', () => {
    expect(MIG).toMatch(/fn_xbz_stock_fast_sync_v3\(p_supplier_id uuid\)/);
    expect(MIG).toMatch(/SECURITY DEFINER/);
    expect(MIG).toMatch(/SET search_path = public/);
    expect(MIG).toMatch(/SET statement_timeout = '120s'/);
  });

  it('declara o caminho de rollback no cabecalho', () => {
    expect(MIG.split('\n')[1]).toContain('-- Rollback: supabase/rollbacks/20261205150000_rollback.sql');
  });
});

describe('rollback de 20261205150000', () => {
  const RB = readFileSync(
    path.resolve(import.meta.dirname, '../../supabase/rollbacks/20261205150000_rollback.sql'),
    'utf8',
  );

  it('restaura a versao anterior, documentando o risco', () => {
    expect(RB).toContain("QuantidadeDisponivel");
    expect(RB).toContain("ATENCAO");
  });
});
