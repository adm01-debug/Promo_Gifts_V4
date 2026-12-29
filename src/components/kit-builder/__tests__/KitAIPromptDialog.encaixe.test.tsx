/**
 * Guarda: o selo "Encaixe requer confer\u00eancia" era apenas informativo.
 * A composi\u00e7\u00e3o entrava no kit mesmo quando o cat\u00e1logo n\u00e3o provava que
 * caberia, e o vendedor s\u00f3 descobria no or\u00e7amento. Agora a aplica\u00e7\u00e3o fica
 * bloqueada at\u00e9 ele assumir a confer\u00eancia explicitamente.
 */
import '@testing-library/jest-dom';
import * as RTL from '@testing-library/react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KitAIPromptDialog } from '../KitAIPromptDialog';
import type { KitBox, KitItem } from '@/lib/kit-builder';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';

// O host do guia lê `?guia=` via `useSearchParams`; sem Router o componente
// explode. Envolve cada render num MemoryRouter em vez de mudar cada chamada.
const render = (ui: ReactNode, opts?: Parameters<typeof RTL.render>[1]) =>
  RTL.render(ui, {
    ...opts,
    wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>,
  });


const invokeEdgeMock = vi.fn();

vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: (...args: unknown[]) => invokeEdgeMock(...args),
}));

const SUGGESTION = {
  kit_type: 'montado' as const,
  box_keywords: ['caixa'],
  item_keywords: ['caneca', 'caneta', 'bloco'],
  target_price_brl: { min: 0, max: 500 },
  narrative: 'Kit equilibrado para onboarding.',
};

// Medidas reais dos itens, mas a caixa vem do cat\u00e1logo sem medidas
// confirmadas: \u00e9 exatamente o caso em que o encaixe n\u00e3o pode ser provado.
const ITEMS = [
  {
    id: 'i1',
    name: 'Caneca Porcelana',
    sku: 'C1',
    imageUrl: null,
    price: 10,
    width: 8,
    height: 9,
    depth: 8,
    volume: 576,
  },
  {
    id: 'i2',
    name: 'Caneta Metal',
    sku: 'P1',
    imageUrl: null,
    price: 5,
    width: 1,
    height: 1,
    depth: 14,
    volume: 14,
  },
  {
    id: 'i3',
    name: 'Bloco de Anota\u00e7\u00f5es',
    sku: 'B1',
    imageUrl: null,
    price: 8,
    width: 10,
    height: 15,
    depth: 1,
    volume: 150,
  },
] as unknown as KitItem[];

const BOXES = [
  {
    id: 'b1',
    name: 'Caixa M',
    sku: 'CX-M',
    imageUrl: null,
    price: 20,
    internalWidth: 0,
    internalHeight: 0,
    internalDepth: 0,
    internalVolume: 0,
    dimensionsKnown: false,
  },
] as unknown as KitBox[];

async function openWithSuggestion(
  onApply: () => void,
  onAppend?: () => void,
  hasExistingItems = false,
) {
  invokeEdgeMock.mockResolvedValue({ data: { suggestion: SUGGESTION }, error: null });
  const user = userEvent.setup();
  render(
    <KitAIPromptDialog
      catalogItems={ITEMS}
      catalogBoxes={BOXES}
      hasExistingItems={hasExistingItems}
      onApply={onApply}
      onAppend={onAppend}
    />,
  );
  await user.click(screen.getByRole('button', { name: /Montar com IA/ }));
  await user.type(
    screen.getByPlaceholderText(/Kit para onboarding/),
    'Kit para onboarding com foco em bem-estar',
  );
  await user.click(screen.getByRole('button', { name: /Gerar sugest\u00f5es/ }));
  await screen.findByText('Encaixe n\u00e3o verificado');
  return user;
}

describe('KitAIPromptDialog \u2014 encaixe n\u00e3o verificado', () => {
  beforeEach(() => {
    invokeEdgeMock.mockReset();
  });

  it('bloqueia aplicar at\u00e9 o vendedor assumir a confer\u00eancia e ent\u00e3o aplica', async () => {
    const onApply = vi.fn();
    const user = await openWithSuggestion(onApply);

    const applyButton = screen.getByRole('button', { name: /Usar esta composi\u00e7\u00e3o/ });
    expect(applyButton).toBeDisabled();

    await user.click(applyButton);
    expect(onApply).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('kit-ai-fit-acknowledge'));
    await waitFor(() => expect(applyButton).toBeEnabled());
    await user.click(applyButton);

    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('bloqueia tamb\u00e9m adicionar ao kit atual enquanto n\u00e3o houver ci\u00eancia', async () => {
    const onAppend = vi.fn();
    await openWithSuggestion(vi.fn(), onAppend, true);

    const appendButton = screen.getByRole('button', { name: /Adicionar ao kit atual/ });
    expect(appendButton).toBeDisabled();
  });
});
