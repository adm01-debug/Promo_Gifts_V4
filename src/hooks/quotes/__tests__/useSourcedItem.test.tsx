import { useState, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { useSourcedItemAvailability, useSourcedItemSync } from '../useSourcedItem';

const h = vi.hoisted(() => ({ mode: vi.fn(), can: vi.fn(), reprice: vi.fn() }));

vi.mock('@/lib/sourced-item/api', () => ({
  fetchManualItemMode: h.mode,
  fetchCanInformCost: h.can,
  fetchLookalikes: vi.fn(),
  fetchQuotationRequests: vi.fn(),
  requestQuotation: vi.fn(),
}));
vi.mock('@/lib/sourced-item/lines', () => ({ repriceSourcedItem: h.reprice }));
vi.mock('@/lib/crm-db', () => ({ invokeCrmDb: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/common/useCurrentOrgId', () => ({ useCurrentOrgId: () => 'org' }));

function wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const line: QuoteItem = {
  id: 'qi-1',
  product_id: '',
  product_name: 'Caixa de teste',
  quantity: 10,
  unit_price: 99,
  price_status: 'firme',
  sourced_item_id: 'si-1',
};

beforeEach(() => vi.clearAllMocks());

describe('o botão só aparece quando dá para usar', () => {
  it.each([
    ['chave desligada', 'livre', true, false],
    ['banco sem a coluna', null, true, false],
    ['banco sem a função', 'automatico', null, false],
    ['ligado', 'automatico', false, true],
  ])('%s', async (_label, mode, can, available) => {
    h.mode.mockResolvedValue(mode);
    h.can.mockResolvedValue(can);
    const { result } = renderHook(() => useSourcedItemAvailability(), { wrapper });
    await waitFor(() => expect(h.mode).toHaveBeenCalled());
    if (mode === 'automatico') await waitFor(() => expect(h.can).toHaveBeenCalled());
    await waitFor(() => expect(result.current.available).toBe(available));
    expect(result.current.canInformCost).toBe(false);
  });
});

describe('quantidade mudou', () => {
  it('pede o valor de novo e aplica na linha', async () => {
    h.reprice.mockResolvedValue({ price_status: 'a_confirmar', unit_price: null });
    const { result } = renderHook(
      () => {
        const [items, setItems] = useState([line]);
        useSourcedItemSync(items, setItems);
        return { items, setItems };
      },
      { wrapper },
    );
    expect(h.reprice).not.toHaveBeenCalled();
    act(() => result.current.setItems([{ ...line, quantity: 500 }]));
    await waitFor(() => expect(result.current.items[0]?.price_status).toBe('a_confirmar'), {
      timeout: 3000,
    });
    expect(result.current.items[0]?.unit_price).toBe(0);
    expect(h.reprice).toHaveBeenCalledTimes(1);
  });
});
