import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  countAttributeFilters,
  readAttributeParams,
  writeAttributeParams,
} from '@/components/filters/filter-panel/attributeFilters';
import { fetchAttributeProductIds, useProductsByAttributes } from '../useProductsByAttributes';

const db = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  calls: [] as string[],
  error: null as { message: string } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'gte', 'lte', 'in', 'order', 'range']) {
        b[m] = (...args: unknown[]) => {
          db.calls.push(`${table}.${m}(${args.join(',')})`);
          return b;
        };
      }
      b.then = (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) =>
        Promise.resolve({ data: db.rows[table] ?? [], error: db.error }).then(ok, fail);
      return b;
    },
  },
}));

describe('filtros por especificação', () => {
  beforeEach(() => {
    db.calls = [];
    db.error = null;
    db.rows = {
      v_products_public: [{ id: 'a' }, { id: 'b' }],
      vw_product_notebook_complete: [{ product_id: 'b' }, { product_id: 'c' }],
    };
  });

  it('cruza capacidade/térmico com os dados de caderno', async () => {
    const ids = await fetchAttributeProductIds({
      capacityMinMl: 300,
      capacityMaxMl: 500,
      isThermal: true,
      notebookMinSheets: 80,
      notebookPaperWeights: ['70'],
      notebookRulings: ['Pautado'],
    });

    expect([...ids]).toEqual(['b']);
    expect(db.calls).toEqual(
      expect.arrayContaining([
        'v_products_public.gte(capacity_ml,300)',
        'v_products_public.lte(capacity_ml,500)',
        'v_products_public.eq(is_thermal,true)',
        'vw_product_notebook_complete.gte(sheet_count,80)',
        'vw_product_notebook_complete.in(weight_gsm,70)',
        'vw_product_notebook_complete.in(ruling_name,Pautado)',
      ]),
    );
  });

  it('sem filtro não consulta; com erro devolve o erro em vez de "nenhum produto"', async () => {
    const vazio = renderHook(() => useProductsByAttributes({}));
    expect(vazio.result.current).toMatchObject({ hasFilter: false, isLoading: false });
    expect(db.calls).toEqual([]);

    db.error = { message: 'sem permissão' };
    const { result } = renderHook(() => useProductsByAttributes({ isThermal: true }));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.isLoading).toBe(false);
  });

  it('contam como filtros e sobrevivem ao endereço da página', () => {
    const filtros = { capacityMinMl: 300, isThermal: true, notebookPaperColors: ['Branco'] };
    const params = new URLSearchParams();
    writeAttributeParams(filtros, params);

    expect(countAttributeFilters(filtros)).toBe(3);
    expect(readAttributeParams((k) => params.get(k))).toEqual(filtros);
  });
});
