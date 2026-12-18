import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const collectionsQuery = vi.hoisted(() => ({
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
}));
const itemsQuery = vi.hoisted(() => ({
  select: vi.fn(),
  eq: vi.fn(),
  order: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => (table === 'collections' ? collectionsQuery : itemsQuery),
  },
}));
vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { usePublicCollection } from '../usePublicCollection';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const collectionRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'col-1',
  name: 'Kit Natal',
  description: 'Sugestões',
  icon_color: '#FF0000',
  icon: '🎁',
  share_expires_at: null,
  is_public: true,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  collectionsQuery.select.mockReturnValue(collectionsQuery);
  collectionsQuery.eq.mockReturnValue(collectionsQuery);
  itemsQuery.select.mockReturnValue(itemsQuery);
  itemsQuery.eq.mockReturnValue(itemsQuery);
});

describe('usePublicCollection', () => {
  it('devolve null quando o token não existe (link inválido)', async () => {
    collectionsQuery.maybeSingle.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => usePublicCollection('inexistente'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('devolve null quando o token já expirou', async () => {
    collectionsQuery.maybeSingle.mockResolvedValue({
      data: collectionRow({ share_expires_at: new Date(Date.now() - 60_000).toISOString() }),
      error: null,
    });
    const { result } = renderHook(() => usePublicCollection('expirado'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('mapeia coleção e itens ordenados quando o token é válido', async () => {
    collectionsQuery.maybeSingle.mockResolvedValue({ data: collectionRow(), error: null });
    itemsQuery.order.mockResolvedValue({
      data: [
        {
          id: 'it-1',
          product_id: 'SKU-1',
          color_name: 'Azul',
          color_hex: '#0000FF',
          thumbnail_url: 'https://x/1.png',
          price_at_save: 12.5,
          notes: 'brinde',
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => usePublicCollection('valido'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toMatchObject({
      id: 'col-1',
      name: 'Kit Natal',
      color: '#FF0000',
      items: [
        {
          id: 'it-1',
          productId: 'SKU-1',
          colorName: 'Azul',
          priceAtSave: 12.5,
        },
      ],
    });
  });

  it('não consulta o banco sem token', () => {
    renderHook(() => usePublicCollection(undefined), { wrapper });
    expect(collectionsQuery.select).not.toHaveBeenCalled();
  });
});
