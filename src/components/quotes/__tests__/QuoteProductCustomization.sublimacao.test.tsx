/**
 * Sublimação é exclusiva: a combinação inválida não entra no orçamento.
 */
import { fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QuoteProductCustomization } from '../QuoteProductCustomization';
import type { PersonalizationItem } from '@/types/customization';

// O componente lê catálogo via react-query; cada render recebe um client isolado.
const render = (ui: ReactNode) =>
  rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {children}
      </QueryClientProvider>
    ),
  });

const gravacao = (locationCode: string, codigoTabela: string): PersonalizationItem => ({
  locationCode,
  locationName: locationCode,
  techniqueId: codigoTabela,
  techniqueName: codigoTabela,
  codigoTabela,
  grupoTecnica: '',
  numberOfColors: 1,
  usaDimensao: false,
  price: { success: true, preco_unitario: 1, setup_total: 0, total_cobrado: 10 },
});

vi.mock('@/components/products/ProductCustomizationOptions', () => ({
  ProductCustomizationOptions: ({
    onSelectionChange,
  }: {
    onSelectionChange: (items: PersonalizationItem[]) => void;
  }) => (
    <button
      type="button"
      onClick={() => onSelectionChange([gravacao('A', 'SERI-01'), gravacao('B', 'SUBL-CAN1-01')])}
    >
      somar sublimação
    </button>
  ),
}));

describe('QuoteProductCustomization — sublimação exclusiva', () => {
  it('mantém a gravação que já estava, recusa a sublimação e explica', () => {
    const onChange = vi.fn();
    render(
      <QuoteProductCustomization
        productId="p1"
        quantity={10}
        existingPersonalizations={[
          {
            technique_id: 'SERI-01',
            location_code: 'A',
            total_cost: 10,
            notes: 'A — SERI-01',
          },
        ]}
        onPersonalizationsChange={onChange}
      />,
    );

    fireEvent.click(screen.getByText('somar sublimação'));

    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ location_code: 'A', technique_id: 'SERI-01' }),
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent('Sublimação é exclusiva');
  });
});
