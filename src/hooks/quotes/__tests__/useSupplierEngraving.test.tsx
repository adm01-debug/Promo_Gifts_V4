import { useState, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngravingItem } from '@/lib/engraving-supply/item';
import { useSupplierEngravingSync } from '../useSupplierEngraving';

const h = vi.hoisted(() => ({ fetchItem: vi.fn(), fetchGroup: vi.fn(), calculate: vi.fn() }));

vi.mock('@/hooks/simulation/useCustomizationPrice', () => ({
  useCustomizationPriceCalculator: () => ({ calculatePriceDetailed: h.calculate }),
}));

vi.mock('@/lib/engraving-supply/api', () => ({
  fetchItemEngraving: h.fetchItem,
  fetchTechniqueGroup: h.fetchGroup,
}));

function wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function useItems(initial: EngravingItem[]) {
  const [items, setItems] = useState(initial);
  useSupplierEngravingSync(items, setItems);
  return { items, setItems };
}

beforeEach(() => {
  h.fetchGroup.mockReset().mockResolvedValue('LASER');
  h.fetchItem.mockReset().mockImplementation(({ quantity }: { quantity: number }) =>
    Promise.resolve({
      mode: 'inclusa',
      included_text: 'Laser',
      technique_groups: ['LASER'],
      supplier_lead_days: null,
      min_quantity: null,
      max_engravings: 1,
      max_colors: null,
      max_width_cm: null,
      max_height_cm: null,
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
      engraving_included_text: 'Laser',
    };
    const { result } = renderHook(() => useItems([saved]), { wrapper });
    expect(h.fetchItem).not.toHaveBeenCalled();
    act(() => result.current.setItems([{ ...saved, quantity: 200 }]));
    await waitFor(() => expect(result.current.items[0]?.unit_price).toBe(11));
  });

  it('com gravação configurada pergunta pela técnica e não troca sozinho', async () => {
    const own = {
      product_id: 'p1',
      quantity: 100,
      unit_price: 10,
      personalizations: [{ technique_id: 't1' }],
    };
    const { result } = renderHook(() => useItems([own, own]), { wrapper });
    await waitFor(() =>
      expect(h.fetchItem).toHaveBeenCalledWith(
        expect.objectContaining({ techniqueGroup: 'LASER' }),
      ),
    );
    expect(h.fetchGroup).toHaveBeenCalledTimes(1);
    expect(h.fetchItem).toHaveBeenCalledTimes(1);
    expect(result.current.items[0]?.unit_price).toBe(10);
  });

  it('gravação que volta a ser nossa recebe de novo o preço da Promo', async () => {
    h.calculate.mockResolvedValue({
      result: { success: true, setup_total: 30, preco_unitario: 0.5, total_cobrado: 80 },
      error: null,
    });
    const outside: EngravingItem = {
      product_id: 'p1',
      quantity: 100,
      unit_price: 10,
      engraving_source: 'promo',
      personalizations: [{ technique_id: 't1', supplier_engraved: true, total_cost: 0 }],
    };
    const { result } = renderHook(() => useItems([outside]), { wrapper });
    await waitFor(() =>
      expect(result.current.items[0]?.personalizations?.[0]).toMatchObject({
        supplier_engraved: false,
        total_cost: 80,
        setup_cost: 30,
      }),
    );
  });
});
