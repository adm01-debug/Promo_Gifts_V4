/**
 * P0 #49 (auditoria 2026-11-28, item 146): o checklist agrupa as pendências
 * por categoria (sem casar o texto da mensagem) e cada linha em alerta leva
 * ao passo do builder onde a pendência é corrigida.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitValidationChecklist } from '@/components/kit-builder/kit-summary/KitValidationChecklist';
import type { KitBox, KitItem, KitState, KitValidationIssue } from '@/lib/kit-builder';

const box: KitBox = {
  id: 'box',
  name: 'Caixa',
  sku: 'BOX',
  imageUrl: null,
  price: 10,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8000,
};
const item: KitItem = {
  id: 'item',
  name: 'Balança de peso',
  sku: 'SKU',
  imageUrl: null,
  price: 5,
  quantity: 1,
  width: 50,
  height: 50,
  depth: 50,
  volume: 125000,
};

function kit(issues: KitValidationIssue[]): KitState {
  return {
    name: 'Kit',
    kitType: 'montado',
    box,
    items: [item],
    personalization: { box: { enabled: false }, items: {} },
    totalItemsVolume: 0,
    availableVolume: 0,
    volumeUsagePercent: 0,
    totalWeight: 0,
    boxPrice: 0,
    itemsPrice: 0,
    personalizationPrice: 0,
    totalPrice: 0,
    isValid: issues.length === 0,
    validationErrors: issues.map((issue) => issue.message),
    validationIssues: issues,
  };
}

function line(label: RegExp) {
  return screen.getByText(label).closest('li') as HTMLElement;
}

afterEach(cleanup);

describe('KitValidationChecklist', () => {
  it('nome do item com "peso" não acende a linha cadastral nem a financeira', () => {
    const incompatible: KitValidationIssue = {
      code: 'item_incompatible',
      category: 'fisica',
      message: 'Balança de peso não é compatível com a caixa selecionada',
      target: 'items',
      lineId: 'item:base',
    };
    render(<KitValidationChecklist kitState={kit([incompatible])} stockStatus="available" />);

    expect(
      within(line(/Itens compatíveis com a caixa/)).getByText(incompatible.message),
    ).toBeTruthy();
    expect(
      within(line(/Caixa, itens e dimensões cadastrados/)).queryByText(/não é compatível/),
    ).toBeNull();
    expect(within(line(/Preços do kit/)).queryByText(/não é compatível/)).toBeNull();
  });

  it('"Corrigir" leva ao passo de destino da pendência', () => {
    const onFixIssue = vi.fn();
    const issues: KitValidationIssue[] = [
      {
        code: 'personalization_incomplete',
        category: 'personalizacao',
        message: 'Conclua técnica e área de aplicação da personalização antes de revisar',
        target: 'personalization',
      },
      {
        code: 'box_dimensions_unknown',
        category: 'cadastral',
        message: 'A caixa selecionada não possui dimensões internas confirmadas',
        target: 'box',
      },
    ];
    render(
      <KitValidationChecklist
        kitState={kit(issues)}
        stockStatus="available"
        onFixIssue={onFixIssue}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: `Corrigir: ${issues[0].message}` }));
    fireEvent.click(screen.getByRole('button', { name: `Corrigir: ${issues[1].message}` }));
    expect(onFixIssue.mock.calls).toEqual([['personalization'], ['box']]);
  });

  it('kit sem pendência não mostra botão de correção', () => {
    render(
      <KitValidationChecklist kitState={kit([])} stockStatus="available" onFixIssue={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /Corrigir/ })).toBeNull();
  });
});
