import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  groupLeadTimeRanges,
  parseLeadTimeInput,
  summarizeLeadTime,
  type LeadTimeBandRow,
} from '@/lib/lead-time/tableLeadTimes';
import { EngravingLeadTimesPanel } from '../EngravingLeadTimesPanel';

const h = vi.hoisted(() => ({ mutate: vi.fn(), bands: [] as LeadTimeBandRow[] }));

vi.mock('@/hooks/gravacao/useTabelasPrecoOficiais', () => ({
  useTabelasPrecoOficiais: () => ({
    rows: [
      { id: 't1', codigo: 'LS01', nome: 'Laser pequeno', grupo_tecnica: 'LASER' },
      { id: 't2', codigo: 'UV01', nome: 'UV digital', grupo_tecnica: 'UV_DIGITAL' },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/gravacao/useEngravingLeadTimes', () => ({
  useEngravingLeadTimes: () => ({
    bands: { data: h.bands, isLoading: false, isError: false, refetch: vi.fn() },
    save: { mutate: h.mutate, isPending: false },
  }),
}));

const band = (id: string, min: number, max: number | null, days: number | null) => ({
  id,
  tableId: 't1',
  minQuantity: min,
  maxQuantity: max,
  days,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.bands = [band('a', 1, 99, 5), band('b', 1, 99, 7), band('c', 100, null, null)];
});

describe('prazo por técnica', () => {
  it('agrupa por quantidade e nunca mostra falta de prazo como zero', () => {
    const ranges = groupLeadTimeRanges(h.bands);
    expect(ranges).toEqual([
      { minQuantity: 1, maxQuantity: 99, ids: ['a', 'b'], days: 7, mixed: true },
      { minQuantity: 100, maxQuantity: null, ids: ['c'], days: null, mixed: false },
    ]);
    expect(summarizeLeadTime(ranges)).toBe('7 dias úteis (há faixas sem prazo)');
    expect(summarizeLeadTime([])).toBe('sem prazo cadastrado');
    expect(parseLeadTimeInput('')).toBeNull();
    expect(parseLeadTimeInput('0')).toBeUndefined();
    expect(parseLeadTimeInput('2.5')).toBeUndefined();
  });

  it('mostra a técnica sem prazo e grava só o campo alterado', () => {
    render(<EngravingLeadTimesPanel />);
    expect(screen.getByText('sem prazo cadastrado')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Editar prazo de Laser pequeno' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('A partir de 100 un.'), {
      target: { value: '10' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar prazo' }));

    expect(h.mutate).toHaveBeenCalledWith([{ ids: ['c'], days: 10 }], expect.anything());
  });
});
