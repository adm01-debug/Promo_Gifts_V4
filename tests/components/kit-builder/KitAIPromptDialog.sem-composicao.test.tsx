/** A IA sugere, o catálogo decide: sem saldo, sem preço que caiba ou com produto repetido. */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { KitAIPromptDialog } from '@/components/kit-builder/KitAIPromptDialog';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import type { KitBox, KitItem } from '@/lib/kit-builder';

vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const caixa: KitBox = {
  id: 'box-1',
  name: 'Caixa rígida',
  sku: 'BOX',
  imageUrl: null,
  price: 15,
  internalWidth: 30,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 12_000,
  dimensionsKnown: true,
};
const garrafa: KitItem = {
  id: 'g',
  name: 'Garrafa',
  sku: 'G',
  imageUrl: null,
  price: 30,
  width: 2,
  height: 2,
  depth: 2,
  volume: 8,
  dimensionsKnown: true,
  quantity: 1,
};

async function sugerir(catalogItems: KitItem[], max = 150) {
  vi.mocked(invokeEdge).mockResolvedValueOnce({
    data: {
      suggestion: {
        kit_type: 'montado',
        box_keywords: ['rígida'],
        item_keywords: ['garrafa'],
        target_price_brl: { min: 0, max },
        narrative: 'Composição pedida.',
      },
    },
    error: null,
  });
  render(
    <KitAIPromptDialog catalogItems={catalogItems} catalogBoxes={[caixa]} onApply={vi.fn()} />,
    { wrapper: MemoryRouter },
  );
  fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
  fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
    target: { value: 'Kit de boas-vindas para novos colaboradores.' },
  });
  fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));
  await screen.findByText('Composição pedida.');
}

const semComposicao = () => {
  expect(screen.getByText(/nenhuma combinação do catálogo atual cabe/i)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /usar esta composição/i })).not.toBeInTheDocument();
};

describe('KitAIPromptDialog — casos negativos da sugestão', () => {
  it('catálogo inteiro sem saldo não vira composição', async () => {
    await sugerir([{ ...garrafa, stock: 0 }]);
    semComposicao();
  });

  it('teto abaixo de item + caixa não vira composição', async () => {
    await sugerir([garrafa], 44.99);
    semComposicao();
  });

  it('o mesmo produto repetido no catálogo entra uma vez só', async () => {
    await sugerir([garrafa, { ...garrafa }]);
    const lista = screen.getByRole('list', { name: 'Itens da composição sugerida' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(1);
  });
});
