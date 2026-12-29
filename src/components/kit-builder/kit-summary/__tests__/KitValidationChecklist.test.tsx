import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { KitState, KitValidationIssue } from '@/lib/kit-builder';
import { KitValidationChecklist } from '../KitValidationChecklist';
import type { KitStockStatus } from '@/hooks/kit-builder/useKitStockValidation';

function makeState(overrides: Partial<KitState> = {}): KitState {
  return {
    name: 'Kit teste',
    kitType: 'fechado',
    box: { id: 'box-1' } as KitState['box'],
    items: [{ id: 'item-1' } as KitState['items'][number]],
    personalization: {} as KitState['personalization'],
    totalItemsVolume: 0,
    availableVolume: 1,
    volumeUsagePercent: 0,
    totalWeight: 0,
    boxPrice: 10,
    itemsPrice: 20,
    personalizationPrice: 0,
    totalPrice: 30,
    isValid: true,
    validationErrors: [],
    validationIssues: [],
    ...overrides,
  } as KitState;
}

const READY_LABEL = 'Kit pronto para orçamento';

function renderChecklist(
  state: KitState,
  stockStatus: KitStockStatus = 'available',
  onFixIssue?: (target: string) => void,
) {
  return render(
    <KitValidationChecklist
      kitState={state}
      stockStatus={stockStatus}
      onFixIssue={onFixIssue as never}
    />,
  );
}

/** Linha do checklist que contém o texto informado. */
function lineOf(text: string): HTMLElement {
  const el = screen.getByText(text).closest('li');
  if (!el) throw new Error(`linha não encontrada para "${text}"`);
  return el as HTMLElement;
}

describe('KitValidationChecklist', () => {
  it('com kit válido e estoque disponível marca a linha final como ok', () => {
    renderChecklist(makeState());

    expect(lineOf(READY_LABEL).querySelector('svg')).toHaveClass('text-success');
  });

  it('com pendência aberta mantém a linha final em pending, mesmo com isValid true', () => {
    // isValid é o flag otimista do estado; o checklist só libera com estoque disponível.
    renderChecklist(makeState(), 'checking');

    expect(lineOf(READY_LABEL).querySelector('svg')).toHaveClass('text-muted-foreground');
    expect(lineOf('Produtos disponíveis em estoque').querySelector('svg')).toHaveClass(
      'animate-spin',
    );
  });

  it('pendência física fica pending quando não há caixa ou itens para medir', () => {
    renderChecklist(makeState({ box: null, items: [], isValid: false }));

    expect(
      lineOf('Itens compatíveis com a caixa (encaixe, volume e peso)').querySelector('svg'),
    ).toHaveClass('text-muted-foreground');
  });

  it('cada categoria pendente acende a própria linha e expõe o botão Corrigir com o destino do issue', async () => {
    const user = userEvent.setup();
    const onFixIssue = vi.fn();
    const issues: KitValidationIssue[] = [
      {
        code: 'box_missing',
        category: 'cadastral',
        message: 'Selecione uma caixa',
        target: 'box',
      },
      {
        code: 'personalization_technique_missing',
        category: 'personalizacao',
        message: 'Escolha a técnica de personalização',
        target: 'personalization',
      },
    ];

    renderChecklist(makeState({ validationIssues: issues, isValid: false }), 'available', onFixIssue);

    const cadastral = lineOf('Caixa, itens e dimensões cadastrados');
    expect(cadastral.querySelector('svg')).toHaveClass('text-warning');
    expect(cadastral).toHaveTextContent('Selecione uma caixa');

    const fisica = lineOf('Itens compatíveis com a caixa (encaixe, volume e peso)');
    expect(fisica.querySelector('svg')).toHaveClass('text-success');

    const personalizacao = lineOf('Personalização com técnica e área definidas');
    expect(personalizacao.querySelector('svg')).toHaveClass('text-warning');

    await user.click(screen.getByRole('button', { name: 'Corrigir: Selecione uma caixa' }));
    await user.click(
      screen.getByRole('button', { name: 'Corrigir: Escolha a técnica de personalização' }),
    );

    expect(onFixIssue.mock.calls).toEqual([['box'], ['personalization']]);
    expect(lineOf(READY_LABEL).querySelector('svg')).toHaveClass('text-muted-foreground');
  });

  it('estoque indisponível derruba a linha final mesmo com kit válido', () => {
    renderChecklist(makeState(), 'unavailable');

    expect(lineOf('Produtos disponíveis em estoque').querySelector('svg')).toHaveClass(
      'text-warning',
    );
    expect(lineOf(READY_LABEL).querySelector('svg')).toHaveClass('text-muted-foreground');
  });

  it('sem onFixIssue não renderiza botão de correção (modo leitura)', () => {
    renderChecklist(
      makeState({
        box: null,
        validationIssues: [
          { code: 'box_missing', category: 'cadastral', message: 'Selecione uma caixa', target: 'box' },
        ],
      }),
    );

    expect(screen.queryByRole('button', { name: /^Corrigir/ })).not.toBeInTheDocument();
    expect(screen.getByText('Selecione uma caixa')).toBeInTheDocument();
  });
});
