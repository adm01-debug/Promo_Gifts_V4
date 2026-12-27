/** Kit salvo e reaberto depois que o catálogo de gravação mudou. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonalizationConfig } from '@/components/kit-builder/PersonalizationConfig';
import type { KitItem, KitItemPersonalization } from '@/lib/kit-builder';

const mocks = vi.hoisted(() => ({ warning: vi.fn(), price: vi.fn() }));

vi.mock('@/hooks/products', () => ({
  useProductCustomizationOptions: () => ({
    isLoading: false,
    data: {
      locations: [
        {
          location_name: 'Frente',
          location_code: 'front',
          options: [
            {
              technique_id: 'laser',
              tecnica_nome: 'Laser',
              grupo_tecnica: 'Gravação',
              codigo_tabela: 'LASER',
              max_cores: 2,
              usa_dimensao: false,
              efetiva_largura_max: 5,
              efetiva_altura_max: 5,
            },
          ],
        },
      ],
    },
  }),
}));
vi.mock('@/hooks/simulation', () => ({
  useCustomizationPriceReactive: (...args: unknown[]) => mocks.price(...args),
}));
vi.mock('@/hooks/mockup/mockupGenerationService', () => ({ generateMockupApi: vi.fn() }));
vi.mock('@/components/admin/ImageUploadButton', () => ({ ImageUploadButton: () => null }));
vi.mock('sonner', () => ({
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: mocks.warning },
}));
vi.mock('@/hooks/storage/useSignedPersonalizationImageUrl', () => ({
  signPersonalizationImageUrl: async (value: string | null | undefined) => value ?? null,
  useSignedPersonalizationImageUrl: (value: string | null | undefined) => ({
    signedUrl: value ?? null,
    isLoading: false,
  }),
}));
vi.mock('@/hooks/kit-builder/useKitBuilderQueries', () => ({
  useKitComponentPrintAreas: () => ({ data: [], isLoading: false }),
}));

const ITEM: KitItem = {
  id: 'p1',
  lineId: 'line-1',
  name: 'Garrafa',
  sku: 'GAR',
  imageUrl: null,
  price: 20,
  quantity: 1,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
};

let estado: KitItemPersonalization;

function Reaberto({ salvo }: { salvo: KitItemPersonalization }) {
  const [queryClient] = useState(() => new QueryClient());
  const [personalizacao, setPersonalizacao] = useState(salvo);
  estado = personalizacao;
  return (
    <QueryClientProvider client={queryClient}>
      <PersonalizationConfig
        box={null}
        items={[ITEM]}
        kitQuantity={50}
        boxPersonalization={{ enabled: false }}
        itemPersonalizations={{ 'line-1': personalizacao }}
        onBoxPersonalizationChange={() => undefined}
        onItemPersonalizationChange={(_id, value) => setPersonalizacao(value)}
      />
    </QueryClientProvider>
  );
}

const SALVO: KitItemPersonalization = {
  enabled: true,
  techniqueId: 'laser',
  techniqueName: 'Laser',
  techniqueCode: 'LASER',
  position: 'Frente',
  positionCode: 'front',
  positionName: 'Frente',
  colors: 1,
  estimatedPrice: 1,
  totalPrice: 60,
  setupCost: 10,
  pricedQuantity: 50,
};

describe('PersonalizationConfig — reabertura com o catálogo mudado', () => {
  beforeEach(() => {
    mocks.warning.mockReset();
    mocks.price.mockReset();
    mocks.price.mockReturnValue({
      loading: false,
      price: { success: true, preco_unitario: 2, setup_total: 10, total_cobrado: 110 },
    });
  });

  it('preço que mudou é atualizado na reabertura, mantendo área e técnica', async () => {
    render(<Reaberto salvo={SALVO} />);
    await waitFor(() => expect(estado.estimatedPrice).toBe(2));
    expect(estado).toMatchObject({ techniqueId: 'laser', positionCode: 'front', totalPrice: 110 });
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it('área que saiu do catálogo limpa técnica e preço e avisa o vendedor', async () => {
    mocks.price.mockReturnValue({ loading: false, price: null });
    render(<Reaberto salvo={{ ...SALVO, positionCode: 'verso', positionName: 'Verso' }} />);
    await waitFor(() => expect(mocks.warning).toHaveBeenCalledTimes(1));
    expect(mocks.warning.mock.calls[0]?.[0]).toContain('"Verso"');
    expect(estado.enabled).toBe(true);
    for (const campo of ['positionCode', 'techniqueId', 'estimatedPrice', 'totalPrice'] as const) {
      expect(estado[campo], campo).toBeUndefined();
    }
  });
});
