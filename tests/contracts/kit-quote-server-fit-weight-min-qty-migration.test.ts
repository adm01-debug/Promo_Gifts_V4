import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migrationPath = resolve(
  process.cwd(),
  'supabase/migrations/20261201060002_kit_quote_server_fit_weight_min_qty.sql',
);
const rollbackPath = resolve(process.cwd(), 'supabase/rollbacks/20261201060002_rollback.sql');

describe('Kit Maker quote: encaixe, peso e pedido mínimo no servidor', () => {
  it('mantém o preço autoritativo e volta a revalidar encaixe/peso, agora com mínimo', async () => {
    const source = await readFile(migrationPath, 'utf8');

    expect(source.split('\n').slice(0, 40).join('\n')).toMatch(
      /-- Rollback: supabase\/rollbacks\/20261201060002_rollback\.sql/,
    );
    expect(source).toContain('_server_total := public.fn_kit_quote_assert_server_price(_quote, _items);');
    expect(source).toContain('public.fn_check_item_fits(_box_id, _line_product_id, _used_liters)');
    expect(source).toContain('box_weight_kg');
    expect(source).toContain('FROM public.vw_products_min_quantity v');
    expect(source).toContain('effective_min_quantity');
    // Encaixe/peso valem para UM kit (o cliente usa item.quantity, não a linha).
    expect(source).toContain('_per_kit_qty := greatest(1, ceil(_line_qty::numeric / _kit_count)::integer);');
    expect(source).toContain('_line_volume := coalesce(_fit.product_volume, 0) * _per_kit_qty;');
    // Mínimo vale para a quantidade total da linha, com a caixa fora.
    expect(source).toContain('_line_qty < _min_qty');
    expect(source).toContain('_line_product_id IS NOT DISTINCT FROM _box_id');
    // Drift guard contra o corpo vivo da 20261128220000.
    expect(source).toContain("'6fe71a2fb635feae0bdfff242946c295'");
    expect(source).toContain('SECURITY INVOKER');
    expect(source).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(source).not.toMatch(/^\s*(BEGIN|COMMIT)\s*;/im);
    expect(source).not.toMatch(/\b(?:DROP|TRUNCATE)\s+(?:TABLE|COLUMN|FUNCTION)\b/i);
  });

  it('rollback restaura o wrapper só com preço autoritativo', async () => {
    const rollback = await readFile(rollbackPath, 'utf8');

    expect(rollback).toContain('CREATE OR REPLACE FUNCTION public.create_kit_quote_transactional');
    expect(rollback).toContain('fn_kit_quote_assert_server_price');
    expect(rollback).not.toContain('fn_check_item_fits');
    expect(rollback).not.toContain('effective_min_quantity');
  });
});
