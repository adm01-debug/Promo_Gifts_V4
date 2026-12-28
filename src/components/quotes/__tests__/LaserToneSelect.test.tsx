/**
 * Tom do laser: aparece só onde a tabela oferece, fica gravado na gravação e sai na proposta.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LaserToneSelect } from '../LaserToneSelect';
import { notesWithTone, toneFromNotes } from '@/lib/customization/laserTone';
import { formatPersonalizationSummary } from '@/lib/quotes/personalizationSummary';

const consulta = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        not: () => consulta(),
      }),
    }),
  },
}));

const TONS = {
  data: [
    {
      codigo_tabela: 'FIBER-PL-01',
      tom_options: [
        { name: 'Laser Claro', default: false },
        { name: 'Laser Escuro', default: true },
      ],
    },
  ],
  error: null,
};

beforeEach(() => {
  consulta.mockReset();
  consulta.mockResolvedValue(TONS);
});

const laser = {
  technique_id: 't1',
  location_name: 'Frente',
  notes: 'Frente — FIBER-PL-01 | 5×3cm',
};
const silk = { technique_id: 't2', location_name: 'Verso', notes: 'Verso — SERI-01' };

describe('tom do laser', () => {
  it('grava a escolha só na gravação que tem tons', async () => {
    const onChange = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <LaserToneSelect personalizations={[laser, silk]} onChange={onChange} />
      </QueryClientProvider>,
    );

    const campo = await screen.findByRole('combobox', { name: /tom do laser — frente/i });
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    await userEvent.selectOptions(campo, 'Laser Claro');

    expect(onChange).toHaveBeenCalledWith([
      { ...laser, notes: 'Frente — FIBER-PL-01 | 5×3cm | Tom: Laser Claro' },
      silk,
    ]);
  });

  it('item sem técnica a laser não consulta nem mostra erro', () => {
    consulta.mockResolvedValue({ data: null, error: { message: 'sem rede' } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <LaserToneSelect personalizations={[silk]} onChange={vi.fn()} />
      </QueryClientProvider>,
    );

    expect(consulta).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('troca e remove o tom sem perder o código nem a medida, e mostra na proposta', () => {
    const claro = notesWithTone(laser.notes, 'Laser Claro');
    const escuro = notesWithTone(claro, 'Laser Escuro');
    expect(toneFromNotes(escuro)).toBe('Laser Escuro');
    expect(notesWithTone(escuro, '')).toBe(laser.notes);
    expect(formatPersonalizationSummary({ technique_name: 'Laser', notes: escuro })).toContain(
      '5×3cm | 1 cor | Laser Escuro',
    );
  });
});
