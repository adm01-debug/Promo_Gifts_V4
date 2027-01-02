/**
 * E575 — tela do Kit Maker: sublimação só em peça branca.
 * Monta a etapa real de personalização e o estado real do kit (useKitBuilder).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PersonalizationConfig } from '../PersonalizationConfig';
import { useKitBuilder } from '@/hooks/kit-builder/useKitBuilder';
import { MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA as AVISO } from '@/lib/personalization/sublimacao-so-branca';
import type { KitItem, KitItemPersonalization } from '@/lib/kit-builder';

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }),
}));

const opcao = (id: string, nome: string, grupo: string, codigo: string) => ({
  technique_id: id,
  tecnica_nome: nome,
  grupo_tecnica: grupo,
  codigo_tabela: codigo,
  efetiva_largura_max: 10,
  efetiva_altura_max: 10,
  max_cores: 1,
  usa_dimensao: false,
});
const catalogo = {
  locations: [
    {
      location_code: 'FRENTE',
      location_name: 'Frente',
      options: [
        opcao('t-sub', 'Sublimação Caneca', 'SUBLIMACAO', 'SUBL-CAN1-01'),
        opcao('t-silk', 'Silk 1 cor', 'SERIGRAFIA', 'SILK-01'),
      ],
    },
  ],
};

vi.mock('@/hooks/products', async (orig) => ({
  ...(await (orig as () => Promise<Record<string, unknown>>)()),
  useProductCustomizationOptions: () => ({ data: catalogo, isLoading: false }),
}));
vi.mock('@/hooks/simulation', async (orig) => ({
  ...(await (orig as () => Promise<Record<string, unknown>>)()),
  useCustomizationPriceReactive: () => ({ price: null, loading: false }),
}));
vi.mock('@/hooks/kit-builder/useKitBuilderQueries', () => ({
  useKitComponentPrintAreas: () => ({ data: undefined }),
  useKitBuilderQueries: () => ({
    boxes: [],
    items: [],
    availableBoxes: [],
    allAvailableBoxes: [],
    availableItems: [],
    allAvailableItems: [],
    completeBoxCatalog: [],
    completeItemCatalog: [],
    filteredItems: [],
    boxFilters: {},
    itemFilters: {},
  }),
}));

const caneca = (cor?: string) =>
  ({
    id: 'prod-1',
    name: 'Caneca',
    sku: 'CAN-1',
    price: 10,
    quantity: 1,
    ...(cor === undefined ? {} : { selectedColor: { name: cor } }),
  }) as unknown as KitItem;

function etapa(cor: string | undefined, onChange: (c: KitItemPersonalization) => void) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonalizationConfig
        box={null}
        items={[caneca(cor)]}
        kitQuantity={10}
        boxPersonalization={{ enabled: false }}
        itemPersonalizations={{ 'prod-1:base': { enabled: true } }}
        onBoxPersonalizationChange={vi.fn()}
        onItemPersonalizationChange={(_id, config) => onChange(config)}
      />
    </QueryClientProvider>,
  );
}
const botao = (nome: RegExp) => screen.getByRole('button', { name: nome });

describe('E575 — Kit Maker: escolha da gravação', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['Azul', 'azul/branco', 'Branco Gelo', undefined])(
    'cor %s: recusa com o motivo na tela e nada é gravado',
    (cor) => {
      const onChange = vi.fn();
      etapa(cor, onChange);
      const sublimacao = botao(/Sublimação Caneca/);
      expect(sublimacao).toBeDisabled();
      expect(sublimacao).toHaveTextContent(AVISO);
      fireEvent.click(sublimacao);
      fireEvent.click(sublimacao);
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it('cor colorida com outra técnica: aceita como antes', () => {
    const onChange = vi.fn();
    etapa('Azul', onChange);
    fireEvent.click(botao(/Silk 1 cor/));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ techniqueId: 't-silk' }));
  });

  it.each(['Branco', 'BRANCO', 'branco '])('cor "%s": aceita a sublimação', (cor) => {
    const onChange = vi.fn();
    etapa(cor, onChange);
    expect(screen.queryByText(AVISO)).toBeNull();
    fireEvent.click(botao(/Sublimação Caneca/));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ techniqueId: 't-sub' }));
  });
});

describe('E575 — Kit Maker: troca de cor depois da sublimação', () => {
  const linha = 'prod-1:base';
  const sublimacao = {
    enabled: true,
    techniqueId: 't-sub',
    techniqueName: 'Sublimação Caneca',
    techniqueCode: 'SUBL-CAN1-01',
    estimatedPrice: 5,
    totalPrice: 50,
    pricedQuantity: 10,
  };

  function kitBrancoComSublimacao() {
    const { result } = renderHook(() => useKitBuilder());
    act(() => {
      result.current.addItem(caneca('Branco'));
    });
    act(() => result.current.setItemPersonalization(linha, sublimacao));
    return result;
  }

  beforeEach(() => vi.clearAllMocks());

  it.each(['updateItemColor', 'updateItemVariant'] as const)(
    '%s: recusa a cor nova, mantém branca, gravação e total, e avisa',
    (acao) => {
      const result = kitBrancoComSublimacao();
      const totalAntes = result.current.kitState.totalPrice;

      act(() => {
        if (acao === 'updateItemColor') result.current.updateItemColor(linha, { name: 'Azul' });
        else result.current.updateItemVariant(linha, { id: 'v-azul', color: { name: 'Azul' } });
      });

      const [item] = result.current.kitState.items;
      expect(item.selectedColor?.name).toBe('Branco');
      expect(result.current.kitState.personalization.items[linha]?.techniqueId).toBe('t-sub');
      expect(result.current.kitState.totalPrice).toBe(totalAntes);
      expect(toast.error).toHaveBeenCalledWith(
        AVISO,
        expect.objectContaining({ id: expect.any(String) }),
      );
    },
  );
});
