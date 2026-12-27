import { createElement, type ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFilteredTechniques } from '@/hooks/mockup/useMockupTechniques';

const invokeExternalRpc = vi.hoisted(() => vi.fn());
const dbInvoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/external-rpc', () => ({ invokeExternalRpc }));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: {} } }) } },
}));

const TECHNIQUES = [
  { id: '1', name: 'Laser', code: 'LAS' },
  { id: '2', name: 'Silk', code: 'SIL' },
];
const PRODUCT = { id: 'prod1' };

function render() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useFilteredTechniques(TECHNIQUES, PRODUCT), {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
}

const option = {
  technique_id: '1',
  tecnica_nome: 'Laser',
  codigo_tabela: 'LAS',
  efetiva_largura_max: 5,
  efetiva_altura_max: 4,
};

describe('useFilteredTechniques', () => {
  beforeEach(() => {
    invokeExternalRpc.mockReset();
    dbInvoke.mockReset();
    sessionStorage.clear();
  });

  it('enquanto o produto carrega, mostra todas as técnicas sem limite', () => {
    invokeExternalRpc.mockReturnValue(new Promise(() => {}));
    const { result } = render();
    expect(result.current.map((t) => [t.name, t.maxWidth])).toEqual([
      ['Laser', null],
      ['Silk', null],
    ]);
  });

  it('filtra pelas técnicas que a função do banco devolve para o produto', async () => {
    invokeExternalRpc.mockResolvedValue({
      product_id: 'prod1',
      locations: [{ location_code: 'F', location_name: 'Frente', options: [option] }],
    });
    const { result } = render();

    await waitFor(() => expect(result.current).toHaveLength(1));
    expect(result.current[0]).toMatchObject({ name: 'Laser', maxWidth: 5, maxHeight: 4 });
    expect(invokeExternalRpc).toHaveBeenCalledWith('fn_get_product_customization_options', {
      p_product_id: 'prod1',
    });
  });

  it('sem locais cadastrados, usa as medidas da tabela de preço sem cache no navegador', async () => {
    invokeExternalRpc.mockResolvedValue({ product_id: 'prod1', locations: [] });
    dbInvoke.mockImplementation(({ table }: { table: string }) =>
      Promise.resolve({
        records:
          table === 'tabela_preco_gravacao_oficial'
            ? [{ id: 't1', codigo_tabela: 'LAS' }]
            : [{ tabela_preco_gravacao_id: 't1', largura_max: 8, altura_max: 6 }],
      }),
    );
    const { result } = render();

    await waitFor(() => expect(result.current[0]?.maxWidth).toBe(8));
    expect(result.current).toHaveLength(2);
    expect(sessionStorage.length).toBe(0);
  });
});
