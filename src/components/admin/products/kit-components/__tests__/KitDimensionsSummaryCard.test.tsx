import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KitDimensionsSummaryCard } from '../KitDimensionsSummaryCard';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));

const LINHA = {
  total_components: 4,
  total_pieces: 6,
  total_weight_g: 1250,
  packaging_ext_length_mm: 300,
  packaging_ext_width_mm: 200,
  packaging_ext_height_mm: 80,
  packaging_int_length_mm: null,
  packaging_int_width_mm: null,
  packaging_int_height_mm: null,
  packaging_material: 'Papelão',
  packaging_type: 'Caixa',
  materials_list: ['Bambu', 'Inox'],
  enrichment_complete: false,
  enrichment_pct: 50,
};

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <KitDimensionsSummaryCard kitId="kit-1" />
    </QueryClientProvider>,
  );
}

describe('KitDimensionsSummaryCard', () => {
  beforeEach(() => h.rpc.mockReset());

  it('mostra peso, pecas, embalagem e a barra de enriquecimento', async () => {
    h.rpc.mockResolvedValue({ data: [LINHA], error: null });
    renderCard();
    await waitFor(() => expect(screen.getByTestId('kit-summary')).toBeInTheDocument());
    expect(h.rpc).toHaveBeenCalledWith('fn_calculate_kit_dimensions', { p_kit_id: 'kit-1' });
    expect(screen.getByText('4 / 6')).toBeInTheDocument();
    expect(screen.getByText('1.250 g')).toBeInTheDocument();
    expect(screen.getByText('300 × 200 × 80 mm')).toBeInTheDocument();
    expect(screen.getByText(/Bambu, Inox/)).toBeInTheDocument();
    expect(screen.getByTestId('kit-summary-pct')).toHaveTextContent('50%');
    expect(screen.getByTestId('kit-summary-alert')).toBeInTheDocument();
  });

  it('nao alerta quando o enriquecimento esta completo', async () => {
    h.rpc.mockResolvedValue({
      data: [{ ...LINHA, enrichment_complete: true, enrichment_pct: 100 }],
      error: null,
    });
    renderCard();
    await waitFor(() => expect(screen.getByTestId('kit-summary')).toBeInTheDocument());
    expect(screen.queryByTestId('kit-summary-alert')).not.toBeInTheDocument();
  });

  it('mostra o vazio quando a funcao devolve zero linhas', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    renderCard();
    await waitFor(() => expect(screen.getByTestId('kit-summary-empty')).toBeInTheDocument());
  });

  it('mostra o erro com opcao de tentar de novo', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    renderCard();
    await waitFor(() => expect(screen.getByTestId('kit-summary-error')).toBeInTheDocument());
    expect(screen.getByText('Tentar de novo')).toBeInTheDocument();
  });

  it('mostra skeleton enquanto carrega', async () => {
    let release: (v: unknown) => void = () => {};
    h.rpc.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    renderCard();
    expect(screen.getByTestId('kit-summary-loading')).toBeInTheDocument();
    release({ data: [], error: null });
    await waitFor(() => expect(screen.getByTestId('kit-summary-empty')).toBeInTheDocument());
  });
});
