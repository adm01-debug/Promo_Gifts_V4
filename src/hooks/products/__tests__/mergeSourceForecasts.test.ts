import { describe, expect, it } from 'vitest';
import { mergeSourceForecasts, processStockEntries, type VariantWithStock } from '../useVariantSupplierSources';

describe('mergeSourceForecasts (Medallion 4.3 item 1)', () => {
  it('junta todas as fontes ativas, soma a mesma data e ordena', () => {
    const merged = mergeSourceForecasts([
      { is_active: true, next_date_1: '2027-02-10', next_quantity_1: 100, next_date_2: '2027-01-05', next_quantity_2: 50 },
      { is_active: true, next_date_1: '2027-01-05', next_quantity_1: 30 },
    ]);
    expect(merged).toEqual([
      { date: '2027-01-05', qty: 80 },
      { date: '2027-02-10', qty: 100 },
    ]);
  });

  it('ignora fonte inativa e quantidade zero ou vazia', () => {
    const merged = mergeSourceForecasts([
      { is_active: false, next_date_1: '2027-01-01', next_quantity_1: 999 },
      { is_active: true, next_date_1: '2027-01-02', next_quantity_1: 0, next_date_2: '2027-01-03', next_quantity_2: null },
    ]);
    expect(merged).toEqual([]);
  });

  it('lê as posições 4 a 6 e guarda no máximo 6 datas', () => {
    const src = Object.fromEntries(
      [1, 2, 3, 4, 5, 6].flatMap((i) => [
        [`next_date_${i}`, `2027-01-0${i}`],
        [`next_quantity_${i}`, i],
      ]),
    );
    const extra = { next_date_1: '2027-03-01', next_quantity_1: 7 };
    const merged = mergeSourceForecasts([src, extra]);
    expect(merged).toHaveLength(6);
    expect(merged[5]).toEqual({ date: '2027-01-06', qty: 6 });
  });

  it('processStockEntries gera entrada para a posição 6', () => {
    const v = {
      id: 'v1', product_id: 'p1', sku: 'S', color_code: null, color_name: 'Azul', color_hex: null,
      stock_quantity: 0, next_entry_date: null, next_entry_quantity: null, selected_thumbnail: null,
      next_date_6: '2027-06-01', next_quantity_6: 12,
    } as VariantWithStock;
    const entries = processStockEntries([v]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ entryIndex: 6, expectedQuantity: 12, expectedDate: '2027-06-01' });
  });
});
