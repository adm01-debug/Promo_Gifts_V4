import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const getSession = vi.fn();
const order = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: () => getSession() },
    from: () => ({ select: () => ({ eq: () => ({ order }) }) }),
  },
}));

import { parsePrintPositions, useProductPrintPositions } from '../useProductPrintPositions';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('parsePrintPositions', () => {
  it('pareia técnica e máx. de cores por índice e ignora 0', () => {
    const [p] = parsePrintPositions([
      {
        id: 'a',
        position_index: 1,
        composed_location: 'Caneta - Corpo',
        component: 'Caneta',
        location: 'Corpo',
        area_label: '100 x 45',
        technique_list: ['Laser', 'Silk Screen'],
        max_colors: ['1', '0'],
      },
    ]);
    expect(p.rotulo).toBe('Caneta - Corpo');
    expect(p.arquivosArea).toEqual([]);
    expect(p.areaLabel).toBe('100 x 45');
    expect(p.tecnicas).toEqual([
      { nome: 'Laser', maxCores: 1 },
      { nome: 'Silk Screen', maxCores: null },
    ]);
  });

  it('descarta linha sem técnica e usa fallback de rótulo', () => {
    const out = parsePrintPositions([
      {
        id: 'x',
        position_index: 1,
        composed_location: null,
        component: 'Bolsa',
        location: 'Frente',
        area_label: null,
        technique_list: [],
        max_colors: [],
      },
      {
        id: 'y',
        position_index: 2,
        composed_location: null,
        component: 'Bolsa',
        location: 'Frente',
        area_label: ' ',
        technique_list: ['Transfer'],
        max_colors: null,
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].rotulo).toBe('Bolsa - Frente');
    expect(out[0].areaLabel).toBeNull();
    expect(out[0].tecnicas[0].maxCores).toBeNull();
  });
});

describe('parsePrintPositions — arquivo da foto da área', () => {
  it('separa a lista de arquivos e ignora vazio', () => {
    const base = {
      position_index: 1,
      composed_location: 'Caneta - Corpo',
      component: 'Caneta',
      location: 'Corpo',
      area_label: null,
      technique_list: ['Laser'],
      max_colors: ['1'],
    };
    const out = parsePrintPositions([
      { ...base, id: 'a', area_image: '11104_1_1_1.png, 11104_1_1_2.png' },
      { ...base, id: 'b', area_image: null },
      { ...base, id: 'c', area_image: ' ' },
    ]);
    expect(out.map((p) => p.arquivosArea)).toEqual([
      ['11104_1_1_1.png', '11104_1_1_2.png'],
      [],
      [],
    ]);
  });
});

describe('useProductPrintPositions', () => {
  beforeEach(() => {
    getSession.mockReset();
    order.mockReset();
  });

  it('sem sessão devolve vazio sem consultar a tabela', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const { result } = renderHook(() => useProductPrintPositions('p1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
    expect(order).not.toHaveBeenCalled();
  });

  it('com sessão devolve posições normalizadas', async () => {
    getSession.mockResolvedValue({ data: { session: { user: {} } } });
    order.mockResolvedValue({
      data: [
        {
          id: 'a',
          position_index: 1,
          composed_location: 'Bolsa - Frente',
          component: 'Bolsa',
          location: 'Frente',
          area_label: '90 x 90',
          technique_list: ['Transfer'],
          max_colors: ['0'],
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => useProductPrintPositions('p1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.[0].tecnicas[0].nome).toBe('Transfer');
  });

  it('erro do banco vira lista vazia (não quebra a PDP)', async () => {
    getSession.mockResolvedValue({ data: { session: { user: {} } } });
    order.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useProductPrintPositions('p1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });
});
