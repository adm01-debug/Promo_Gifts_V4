/**
 * E575 — tela do orçamento: sublimação só em peça branca.
 * Monta os componentes reais (personalização → local → cartão da técnica) sobre o
 * estado real dos itens (useQuoteItems); só o catálogo e o preço são fictícios.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { QuoteProductCustomization } from '../QuoteProductCustomization';
import { useQuoteItems } from '@/hooks/quotes/useQuoteItems';
import { calculateQuoteTotals } from '@/hooks/quotes/quoteHelpers';
import { MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA as AVISO } from '@/lib/personalization/sublimacao-so-branca';
import type { QuoteItem } from '@/hooks/quotes';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const opcao = (id: string, nome: string, grupo: string, codigo: string) => ({
  technique_id: id,
  tecnica_nome: nome,
  grupo_tecnica: grupo,
  codigo_tabela: codigo,
  efetiva_largura_max: 10,
  efetiva_altura_max: 10,
  max_cores: 1,
});
const catalogo = {
  locations: [
    {
      location_code: 'FRENTE',
      location_name: 'Frente',
      location_order: 1,
      options: [
        opcao('t-sub', 'Sublimação Caneca', 'SUBLIMACAO', 'SUBL-CAN1-01'),
        opcao('t-silk', 'Silk 1 cor', 'SERIGRAFIA', 'SILK-01'),
      ],
    },
  ],
};

vi.mock('@/hooks/products/useProductCustomizationOptions', () => ({
  useProductCustomizationOptions: () => ({
    data: catalogo,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/simulation/useCustomizationPrice', () => ({
  useCustomizationPriceCalculator: () => ({ calculatePrice: vi.fn() }),
}));
vi.mock('@/components/products/customization/ConfigurationPanelV6', () => ({
  ConfigurationPanelV6: (props: {
    technique: { technique_id: string };
    onPriceCalculated: (id: string, price: unknown) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        props.onPriceCalculated(props.technique.technique_id, {
          success: true,
          preco_unitario: 5,
          total_cobrado: 50,
          setup_total: 0,
        })
      }
    >
      confirmar gravação
    </button>
  ),
}));

const item = (cor: string | undefined): QuoteItem => ({
  product_id: 'p1',
  product_name: 'Caneca',
  quantity: 10,
  unit_price: 20,
  color_name: cor,
});

let atual: QuoteItem[] = [];
function Tela({ inicial }: { inicial: QuoteItem }) {
  const { items, handlePersonalizationsChange } = useQuoteItems([inicial]);
  atual = items;
  return (
    <QuoteProductCustomization
      productId="p1"
      quantity={10}
      colorName={items[0].color_name}
      existingPersonalizations={items[0].personalizations}
      onPersonalizationsChange={(p) => handlePersonalizationsChange(0, p)}
    />
  );
}

const cartao = (id: string) => screen.getByTestId(`customization-technique-card-${id}`);
const total = () => calculateQuoteTotals({}, atual).subtotal;

describe('E575 — orçamento: sublimação na tela', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it.each(['Azul', 'azul/branco', 'Branco Gelo', undefined])(
    'cor %s: recusa com o motivo na tela e não entra no item nem no total',
    (cor) => {
      render(<Tela inicial={item(cor)} />);
      expect(cartao('t-sub')).toBeDisabled();
      expect(cartao('t-sub')).toHaveTextContent(AVISO);
      fireEvent.click(cartao('t-sub'));
      fireEvent.click(cartao('t-sub'));
      expect(screen.queryByText('confirmar gravação')).toBeNull();
      expect(atual[0].personalizations ?? []).toHaveLength(0);
      expect(total()).toBe(200);
    },
  );

  it('cor colorida com outra técnica: aceita como antes', () => {
    render(<Tela inicial={item('Azul')} />);
    expect(cartao('t-silk')).not.toHaveTextContent(AVISO);
    fireEvent.click(cartao('t-silk'));
    fireEvent.click(screen.getByText('confirmar gravação'));
    expect(atual[0].personalizations?.map((p) => p.technique_id)).toEqual(['t-silk']);
    expect(total()).toBe(250);
  });

  it.each(['Branco', 'BRANCO', 'branco '])('cor "%s": aceita e soma no total', (cor) => {
    render(<Tela inicial={item(cor)} />);
    expect(screen.queryByText(AVISO)).toBeNull();
    fireEvent.click(cartao('t-sub'));
    fireEvent.click(screen.getByText('confirmar gravação'));
    expect(atual[0].personalizations?.map((p) => p.technique_id)).toEqual(['t-sub']);
    expect(total()).toBe(250);
  });

  it('reabrir item colorido já gravado com sublimação: avisa e não reaplica', () => {
    const antigo = {
      ...item('Azul'),
      personalizations: [
        { technique_id: 't-sub', technique_name: 'Sublimação Caneca', location_code: 'FRENTE' },
      ],
    };
    render(<Tela inicial={antigo} />);
    expect(toast.error).toHaveBeenCalledWith(
      AVISO,
      expect.objectContaining({ id: expect.any(String) }),
    );
    expect(cartao('t-sub')).toBeDisabled();
    expect(screen.queryByText('confirmar gravação')).toBeNull();
  });
});
