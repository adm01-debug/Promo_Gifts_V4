/**
 * ConfigurationPanelV6 — técnica de tabela de preço desligada (`a_confirmar`):
 *  - mostra "Gravação a confirmar com a produção" (aviso neutro, não erro vermelho);
 *  - não chama a RPC de preço quando a opção já vem marcada;
 *  - quando a RPC responde `a_confirmar`, mostra a mesma mensagem;
 *  - "Adicionar ao orçamento" segue o comportamento de "sem preço": não envia valor.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfigurationPanelV6 } from '../ConfigurationPanelV6';
import type { TechniqueOption } from '@/types/customization';

const hookState: {
  price: unknown;
  loading: boolean;
  error: string | null;
  aConfirmar?: boolean;
} = { price: null, loading: false, error: null };
const hookCalls: Array<string | null> = [];

vi.mock('@/hooks/simulation', () => ({
  useCustomizationPriceReactive: (techniqueId: string | null) => {
    hookCalls.push(techniqueId);
    return hookState;
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    // eslint-disable-next-line @typescript-eslint/require-await -- assinatura assíncrona intencional (mock/interface Promise)
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: () => ({
      // eslint-disable-next-line @typescript-eslint/require-await -- assinatura assíncrona intencional (mock/interface Promise)
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
      // eslint-disable-next-line @typescript-eslint/require-await -- assinatura assíncrona intencional (mock/interface Promise)
      upsert: async () => ({ error: null }),
    }),
  },
}));

function makeTechnique(over: Partial<TechniqueOption> = {}): TechniqueOption {
  return {
    technique_id: 'tec-1',
    codigo_tabela: 'DECALQUE-01',
    tecnica_nome: 'Decalque',
    grupo_tecnica: 'DECALQUE',
    variacao_label: 'Decalque',
    max_width: 5,
    max_height: 5,
    gravacao_largura_max: 5,
    gravacao_altura_max: 5,
    efetiva_largura_max: 5,
    efetiva_altura_max: 5,
    shape: 'rectangle',
    is_curved: false,
    usa_dimensao: false,
    cobra_por_cor: false,
    max_cores: 1,
    ...over,
  };
}

beforeEach(() => {
  hookState.price = null;
  hookState.loading = false;
  hookState.error = null;
  hookState.aConfirmar = undefined;
  hookCalls.length = 0;
});

describe('ConfigurationPanelV6 — a confirmar com a produção', () => {
  it('opção marcada a_confirmar: mostra o aviso, não chama a RPC e não envia valor ao orçamento', () => {
    const onPriceCalculated = vi.fn();
    render(
      <ConfigurationPanelV6
        technique={makeTechnique({ a_confirmar: true })}
        quantity={100}
        onPriceCalculated={onPriceCalculated}
      />,
    );

    expect(screen.getByTestId('customization-a-confirmar')).toHaveTextContent(
      'Gravação a confirmar com a produção',
    );
    expect(hookCalls.every((id) => id === null)).toBe(true);
    expect(screen.queryByText('Aguardando cálculo...')).not.toBeInTheDocument();
    expect(screen.queryByTestId('customization-total-price')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('customization-confirm-button'));
    expect(onPriceCalculated).not.toHaveBeenCalled();
    expect(screen.getAllByText('Gravação a confirmar com a produção')).toHaveLength(2);
    expect(screen.queryByText('Erro ao calcular preço')).not.toBeInTheDocument();
  });

  it('RPC responde a_confirmar: mesma mensagem, sem o erro vermelho', () => {
    hookState.error = 'Gravação a confirmar com a produção';
    hookState.aConfirmar = true;
    const onPriceCalculated = vi.fn();
    const { container } = render(
      <ConfigurationPanelV6
        technique={makeTechnique()}
        quantity={100}
        onPriceCalculated={onPriceCalculated}
      />,
    );

    expect(hookCalls.every((id) => id === 'tec-1')).toBe(true);
    expect(screen.getByTestId('customization-a-confirmar')).toBeInTheDocument();
    expect(container.querySelector('.text-destructive')).toBeNull();

    fireEvent.click(screen.getByTestId('customization-confirm-button'));
    expect(onPriceCalculated).not.toHaveBeenCalled();
  });

  it('técnica com preço normal não mostra o aviso', () => {
    render(
      <ConfigurationPanelV6
        technique={makeTechnique()}
        quantity={100}
        onPriceCalculated={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('customization-a-confirmar')).not.toBeInTheDocument();
  });
});
