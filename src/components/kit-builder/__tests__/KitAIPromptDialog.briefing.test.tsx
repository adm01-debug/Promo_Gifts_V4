import * as RTL from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { KitAIPromptDialog } from '@/components/kit-builder/KitAIPromptDialog';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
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


vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

const suggestion = {
  kit_type: 'montado' as const,
  box_keywords: ['rígida'],
  item_keywords: ['garrafa', 'caderno', 'caneta'],
  target_price_brl: { min: 100, max: 150 },
  narrative: 'Uma composição corporativa equilibrada.',
};

const responseFixture = JSON.parse(
  readFileSync(
    resolve(process.cwd(), 'supabase/functions/kit-ai-builder/fixtures/response.v2.json'),
    'utf8',
  ),
);

const catalogItems: KitItem[] = ['Garrafa', 'Caderno', 'Caneta'].map((name, index) => ({
  id: `product-${index}`,
  name,
  sku: `SKU-${index}`,
  imageUrl: null,
  price: 30,
  width: 2,
  height: 2,
  depth: 2,
  volume: 8,
  dimensionsKnown: true,
  quantity: 1,
}));
const catalogBoxes: KitBox[] = [
  {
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
  },
];

function openDialog() {
  render(
    <KitAIPromptDialog catalogItems={catalogItems} catalogBoxes={catalogBoxes} onApply={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
}

const typePrompt = (value: string) =>
  fireEvent.change(screen.getByLabelText(/o que você deseja/i), { target: { value } });
const generate = () => fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

describe('KitAIPromptDialog: retorno da geração', () => {
  beforeEach(() => {
    vi.mocked(invokeEdge).mockReset();
    vi.mocked(toast.info).mockReset();
  });

  it('avisa, junto do preço, que gravação e frete ficam fora', async () => {
    vi.mocked(invokeEdge).mockResolvedValue({
      data: { suggestion },
      error: null,
      requestId: 'r1',
    });
    openDialog();
    typePrompt('Kit de boas-vindas para novos colaboradores.');
    generate();

    expect(await screen.findByText(/não incluídos neste valor: gravação e frete/i)).toBeVisible();
  });

  it('aceita a resposta no formato registrado pela edge', async () => {
    vi.mocked(invokeEdge).mockResolvedValue({
      data: responseFixture,
      error: null,
      requestId: 'r1',
    });
    openDialog();
    typePrompt('Kit de boas-vindas para novos colaboradores.');
    generate();

    expect(await screen.findByText(responseFixture.suggestion.description)).toBeInTheDocument();
  });

  it('mantém a sugestão, marca como desatualizada e permite cancelar a nova geração', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({
      data: { suggestion },
      error: null,
      requestId: 'r1',
    });
    openDialog();
    typePrompt('Kit de boas-vindas para novos colaboradores.');
    generate();
    await screen.findByText(suggestion.narrative);
    expect(screen.queryByText(/sugestão desatualizada/i)).not.toBeInTheDocument();

    typePrompt('Kit premium para clientes especiais.');
    expect(screen.getByText(/sugestão desatualizada/i)).toBeInTheDocument();

    vi.mocked(invokeEdge).mockReturnValueOnce(new Promise(() => undefined));
    generate();
    expect(screen.getByText(suggestion.narrative)).toBeInTheDocument();
    expect(screen.getByText(/gerando nova sugestão/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /cancelar geração/i }));
    expect(toast.info).toHaveBeenCalledWith('Geração cancelada.');
    expect(screen.getByRole('button', { name: /gerar sugestões/i })).toBeEnabled();
    expect(screen.getByText(suggestion.narrative)).toBeInTheDocument();
  });

  it('mostra o erro no próprio campo quando a descrição é curta', async () => {
    openDialog();
    typePrompt('kit');

    await waitFor(() =>
      expect(screen.getByText('Descreva com pelo menos 6 caracteres.')).toBeInTheDocument(),
    );
    expect(screen.getByLabelText(/o que você deseja/i)).toHaveAttribute('aria-invalid', 'true');
  });
});
