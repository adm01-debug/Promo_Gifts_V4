import { useState, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngravingItem, EngravingPatch } from '@/lib/engraving-supply/item';
import { useQuoteItems } from '../useQuoteItems';
import { useSupplierEngravingSync } from '../useSupplierEngraving';

const h = vi.hoisted(() => ({ fetchItem: vi.fn() }));

vi.mock('@/lib/engraving-supply/api', () => ({
  fetchItemEngraving: h.fetchItem,
  fetchSupplyRule: vi.fn(),
  fetchTechniqueGroup: vi.fn(),
}));

function wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function useItems(initial: EngravingItem[]) {
  const [items, setItems] = useState(initial);
  useSupplierEngravingSync(items, (index, patch: EngravingPatch) =>
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item))),
  );
  return { items, setItems };
}

beforeEach(() => {
  h.fetchItem.mockReset().mockImplementation(({ quantity }: { quantity: number }) =>
    Promise.resolve({
      mode: 'inclusa',
      included_text: 'Laser',
      supplier_lead_days: null,
      min_quantity: null,
      sale_unit_extra: quantity >= 200 ? 1 : 2,
      rule_id: 'r1',
      origem: 'fornecedor',
      bloqueio: null,
    }),
  );
});

describe('aplicação automática no orçamento', () => {
  it('aplica no item novo e não mexe no item já salvo', async () => {
    const { result } = renderHook(
      () =>
        useItems([
          { product_id: 'novo', quantity: 100, unit_price: 10 },
          { id: 'i1', product_id: 'salvo', quantity: 100, unit_price: 10 },
        ]),
      { wrapper },
    );
    await waitFor(() => expect(result.current.items[0]?.unit_price).toBe(12));
    expect(result.current.items[1]?.unit_price).toBe(10);
    expect(h.fetchItem).toHaveBeenCalledTimes(1);
  });

  it('item salvo é reavaliado quando a quantidade muda', async () => {
    const saved: EngravingItem = {
      id: 'i1',
      product_id: 'salvo',
      quantity: 100,
      unit_price: 12,
      engraving_source: 'fornecedor',
      engraving_rule_id: 'r1',
      engraving_sale_unit_extra: 2,
    };
    const { result } = renderHook(() => useItems([saved]), { wrapper });
    expect(h.fetchItem).not.toHaveBeenCalled();
    act(() => result.current.setItems([{ ...saved, quantity: 200 }]));
    await waitFor(() => expect(result.current.items[0]?.unit_price).toBe(11));
  });
});

describe('estado do item', () => {
  it('ao tirar a gravação da Promo, descarta o custo lido do banco', () => {
    const { result } = renderHook(() =>
      useQuoteItems([
        {
          product_id: 'p1',
          product_name: 'Garrafa',
          quantity: 100,
          unit_price: 10,
          has_personalization: true,
          personalization_cost: 80,
          personalizations: [{ technique_id: 't1', total_cost: 80 }],
        },
      ]),
    );
    act(() =>
      result.current.updateItemEngraving(0, {
        engraving_source: 'fornecedor',
        unit_price: 12,
        personalizations: [],
      }),
    );
    expect(result.current.items[0]).toMatchObject({ unit_price: 12, personalizations: [] });
    expect(result.current.items[0]?.personalization_cost).toBeUndefined();
    expect(result.current.items[0]?.has_personalization).toBeUndefined();
  });
});
