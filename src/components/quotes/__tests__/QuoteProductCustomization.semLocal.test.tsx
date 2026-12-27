/**
 * Reconfigurar uma gravação vinda de modelo antigo (sem local) substitui, não duplica.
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

vi.mock('@/components/products/ProductCustomizationOptions', () => ({
  ProductCustomizationOptions: ({
    onSelectionChange,
  }: {
    onSelectionChange: (items: PersonalizationItem[]) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onSelectionChange([
          {
            locationCode: 'FRENTE',
            locationName: 'Frente',
            techniqueId: 't1',
            techniqueName: 'Laser',
            codigoTabela: 'FIBER-PL-01',
            grupoTecnica: 'LASER',
            numberOfColors: 1,
            usaDimensao: false,
            price: { success: true, preco_unitario: 2, setup_total: 50, total_cobrado: 50 },
          },
        ])
      }
    >
      configurar
    </button>
  ),
}));

describe('QuoteProductCustomization — gravação sem local', () => {
  it('troca a antiga da mesma técnica e mantém as outras', () => {
    const onChange = vi.fn();
    render(
      <QuoteProductCustomization
        productId="p1"
        quantity={10}
        existingPersonalizations={[
          { technique_id: 't1', technique_name: 'Laser', total_cost: 40 },
          { technique_id: 't9', technique_name: 'Silk', total_cost: 30 },
        ]}
        onPersonalizationsChange={onChange}
      />,
    );

    fireEvent.click(screen.getByText('configurar'));

    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ technique_id: 't9', total_cost: 30 }),
      expect.objectContaining({ technique_id: 't1', location_code: 'FRENTE', total_cost: 50 }),
    ]);
  });
});
