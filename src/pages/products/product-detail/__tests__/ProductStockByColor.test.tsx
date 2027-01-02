import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '@/components/ui/tooltip';
import { useProductStockSyncedAt } from '@/hooks/products/useProductStockSyncedAt';
import type { ProductVariation } from '@/types/product-catalog';
import { formatStockInformedAt, pickNextArrival } from '@/utils/stock-availability';

import { ProductStockByColor } from '../ProductStockByColor';

const db = vi.hoisted(() => ({
  consult: { data: [] as unknown, error: null as { code?: string; message: string } | null },
  sources: [] as Record<string, unknown>[],
  stamps: [] as { variant_id: string; stock_synced_at: string }[],
}));

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (fn: string) =>
    Promise.resolve(
      fn === 'fn_variant_stock_consult' ? db.consult : { data: db.stamps, error: null },
    ),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ in: () => Promise.resolve({ data: db.sources, error: null }) }),
    }),
  },
}));

const variation = (id: string, name: string, stock: number) =>
  ({ id, stock, color: { name, hex: '#000000' } }) as unknown as ProductVariation;

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider>{children}</TooltipProvider>
    </QueryClientProvider>
  );
}

function renderStock(
  variations: ProductVariation[],
  selected: ProductVariation | null = variations[0],
  stockSyncedAt: string | null = null,
) {
  return render(
    <ProductStockByColor
      variations={variations}
      selectedVariation={selected}
      onSelectVariation={() => {}}
      stockSyncedAt={stockSyncedAt}
      fallbackStockClass=""
      totalStock={0}
    />,
    { wrapper },
  );
}

const chip = (name: RegExp) => screen.findByRole('button', { name });

describe('E571 estoque na tela do produto', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-02T12:00:00-03:00'));
    db.consult = { data: [], error: null };
    db.sources = [];
    db.stamps = [];
  });
  afterEach(() => vi.useRealTimers());

  it('CONSULTE mostra "Sob consulta" e a próxima chegada, nunca 0', async () => {
    db.consult = { data: [{ variant_id: 'a' }], error: null };
    db.sources = [{ variant_id: 'a', next_date_1: '2027-02-15', next_quantity_1: 3700 }];
    renderStock([variation('a', 'Branco', 0)]);

    const button = await chip(/Cor Branco, Sob consulta/);
    expect(button).toHaveTextContent(/^Sob consulta$/);
    expect(await screen.findByText('Próxima chegada: 15/02/2027 (3.700 un.)')).toBeInTheDocument();
    expect(screen.queryByText(/Sem estoque/)).not.toBeInTheDocument();
  });

  it('CONSULTE sem previsão mostra "Sem previsão informada"', async () => {
    db.consult = { data: [{ variant_id: 'a' }], error: null };
    renderStock([variation('a', 'Branco', 0)]);

    expect(await screen.findByText('Sem previsão informada')).toBeInTheDocument();
    expect(screen.getByText('Branco: Sob consulta')).toBeInTheDocument();
  });

  it('zero sem CONSULTE é "Sem estoque" e 150 continua 150', async () => {
    renderStock([variation('a', 'Azul', 0), variation('b', 'Preto', 150)]);

    expect(await chip(/Cor Azul, Sem estoque/)).toHaveTextContent(/^Sem estoque$/);
    expect(await chip(/Cor Preto, 150 unidades/)).toHaveTextContent(/^150$/);
    expect(screen.queryByText(/Sob consulta/)).not.toBeInTheDocument();
  });

  it('falha na consulta avisa e não mostra zero', async () => {
    db.consult = { data: null, error: { code: '42501', message: 'permission denied' } };
    renderStock([variation('a', 'Azul', 0)]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível conferir a situação do estoque',
    );
    expect(await chip(/Cor Azul, estoque não conferido/)).toHaveTextContent(/^—$/);
  });

  it('banco sem a função nova mantém o número de hoje, sem erro', async () => {
    db.consult = { data: null, error: { code: 'PGRST202', message: 'not found' } };
    renderStock([variation('a', 'Azul', 0)]);

    expect(await chip(/Cor Azul, 0 unidades/)).toHaveTextContent(/^0$/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('mostra a hora do dado, não a atual; sem carimbo avisa', () => {
    expect(formatStockInformedAt('2026-12-13T21:53:00.154922+00:00')).toBe(
      'Estoque informado em 13/12/2026 às 18:53',
    );
    expect(formatStockInformedAt(null)).toBe('Data do estoque não informada');
    expect(formatStockInformedAt('x')).toBe('Data do estoque não informada');
  });

  it('cor selecionada sem carimbo não herda a hora de outra; sem seleção usa a mais antiga', async () => {
    db.stamps = [
      { variant_id: 'a', stock_synced_at: '2027-01-01T10:00:00Z' },
      { variant_id: 'b', stock_synced_at: '2026-12-13T10:00:00Z' },
    ];
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const { result } = renderHook(
      () => ({
        none: useProductStockSyncedAt(list, null),
        missing: useProductStockSyncedAt(list, 'c'),
      }),
      { wrapper },
    );

    await vi.waitFor(() => expect(result.current.none).toBe('2026-12-13T10:00:00Z'));
    expect(result.current.missing).toBeNull();
  });

  it('próxima chegada: 6 posições fora de ordem, vencida, inválida e hoje', () => {
    const six = {
      next_date_1: '2027-06-01',
      next_date_2: '2026-12-30',
      next_date_3: 'data ruim',
      next_date_4: '2027-02-30',
      next_date_5: '2027-05-01',
      next_date_6: '2027-03-10',
      next_quantity_6: 40,
    };
    expect(pickNextArrival([six])).toEqual({ date: '2027-03-10', quantity: 40 });
    expect(pickNextArrival([{ next_date_1: '2026-12-31', next_quantity_1: 5 }])).toBeNull();
    // 23h de 02/01 em São Paulo já é 03/01 em UTC: a previsão de hoje continua valendo.
    expect(
      pickNextArrival([{ next_date_1: '2027-01-02' }], new Date('2027-01-03T02:00:00Z')),
    ).toEqual({ date: '2027-01-02', quantity: null });
    expect(
      pickNextArrival([
        { is_active: false, next_date_1: '2027-01-05', next_quantity_1: 1 },
        { next_date_1: '2027-01-09', next_quantity_1: 2 },
        { next_date_2: '2027-01-09', next_quantity_2: 3 },
      ]),
    ).toEqual({ date: '2027-01-09', quantity: 5 });
  });
});
