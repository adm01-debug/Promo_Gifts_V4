import * as RTL from '@testing-library/react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  KitAIPromptDialog,
  buildAlternativeTitle,
  buildBriefDescription,
  mapKitAiErrorMessage,
} from '@/components/kit-builder/KitAIPromptDialog';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { toast } from 'sonner';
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
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const suggestion = {
  kit_type: 'montado' as const,
  box_keywords: ['rígida'],
  item_keywords: ['garrafa', 'caderno', 'caneta'],
  target_price_brl: { min: 100, max: 150 },
  narrative: 'Uma composição corporativa equilibrada.',
};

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

describe('KitAIPromptDialog', () => {
  it('collects an explicit briefing and applies only the returned filters after confirmation', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({ data: { suggestion }, error: null });
    const onApply = vi.fn();
    render(
      <KitAIPromptDialog
        catalogItems={catalogItems}
        catalogBoxes={catalogBoxes}
        onApply={onApply}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit de boas-vindas sustentável para novos colaboradores.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

    await waitFor(() => expect(screen.getByText(suggestion.narrative)).toBeInTheDocument());
    expect(invokeEdge).toHaveBeenCalledWith(
      'kit-ai-builder',
      expect.objectContaining({
        body: expect.objectContaining({ prompt: expect.stringContaining('boas-vindas') }),
        // Guarda de regressão: maxRetries em safeAuthCall conta tentativas
        // TOTAIS (não "retries extras") — 0 faz a function nunca ser chamada
        // (achado do Codex review na PR #1898). Deve ser 1 (só a tentativa
        // inicial, sem retry, por ser chamada billável/não-idempotente).
        maxRetries: 1,
      }),
    );
    expect(screen.getByText(/estoque e preço comercial/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /usar esta composição/i }));
    expect(onApply).toHaveBeenCalledWith(
      suggestion,
      expect.objectContaining({ box: expect.objectContaining({ id: 'box-1' }) }),
      undefined,
    );
  });

  it('etapa 17: usa título, descrição e estilo devolvidos pela IA em vez do fallback derivado do briefing', async () => {
    const namedSuggestion = {
      ...suggestion,
      title: 'Kit Boas-Vindas Sustentável',
      description: 'Composição pensada para o primeiro dia do novo colaborador.',
      style_tag: 'Sustentável',
    };
    vi.mocked(invokeEdge).mockResolvedValueOnce({
      data: { suggestion: namedSuggestion },
      error: null,
    });
    render(
      <KitAIPromptDialog
        catalogItems={catalogItems}
        catalogBoxes={catalogBoxes}
        onApply={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit de boas-vindas sustentável para novos colaboradores.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

    await waitFor(() =>
      expect(screen.getByText('Kit Boas-Vindas Sustentável')).toBeInTheDocument(),
    );
    expect(
      screen.getByText('Composição pensada para o primeiro dia do novo colaborador.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sustentável')).toBeInTheDocument();
    expect(screen.queryByText('Kit sugerido')).not.toBeInTheDocument();
  });

  it('etapa 17: mantém o fallback derivado do briefing quando a IA não devolve título/descrição/estilo', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({ data: { suggestion }, error: null });
    render(
      <KitAIPromptDialog
        catalogItems={catalogItems}
        catalogBoxes={catalogBoxes}
        onApply={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit de boas-vindas sustentável para novos colaboradores.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

    await waitFor(() => expect(screen.getByText(suggestion.narrative)).toBeInTheDocument());
    expect(screen.getByText('Kit sugerido')).toBeInTheDocument();
  });

  it('aplica a quantidade escolhida no briefing junto com a composição', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({ data: { suggestion }, error: null });
    const onApply = vi.fn();
    render(
      <KitAIPromptDialog
        catalogItems={catalogItems}
        catalogBoxes={catalogBoxes}
        onApply={onApply}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit corporativo sustentável para cinquenta colaboradores.' },
    });
    fireEvent.click(screen.getByLabelText('Quantidade de kits'));
    fireEvent.click(await screen.findByRole('option', { name: '50 kits' }));
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));
    await screen.findByText(suggestion.narrative);
    fireEvent.click(screen.getByRole('button', { name: /usar esta composição/i }));

    expect(onApply).toHaveBeenCalledWith(suggestion, expect.any(Object), 50);
  });

  it('keeps an empty result state truthful before a suggestion is generated', () => {
    render(<KitAIPromptDialog onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));

    expect(screen.getByText('Sua sugestão aparecerá aqui')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /gerar sugestões/i })).toBeDisabled();
  });

  it('does not apply a malformed AI response', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({
      data: {
        suggestion: {
          ...suggestion,
          target_price_brl: { min: 250, max: 100 },
        },
      },
      error: null,
    });
    render(<KitAIPromptDialog onApply={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit de boas-vindas sustentável para novos colaboradores.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

    await waitFor(() => {
      expect(screen.queryByText(suggestion.narrative)).not.toBeInTheDocument();
    });
  });

  it('renders a thumbnail collage of the composition items beside the box photo', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({ data: { suggestion }, error: null });
    const itemsWithImages = catalogItems.map((item, index) => ({
      ...item,
      imageUrl: `https://cdn.example.test/item-${index}.jpg`,
    }));
    render(
      <KitAIPromptDialog
        catalogItems={itemsWithImages}
        catalogBoxes={catalogBoxes}
        onApply={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit de boas-vindas sustentável para novos colaboradores.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

    await waitFor(() => expect(screen.getByText(suggestion.narrative)).toBeInTheDocument());
    expect(screen.getByAltText('Garrafa')).toHaveAttribute(
      'src',
      'https://cdn.example.test/item-0.jpg',
    );
  });

  it('mostra a mensagem de negócio mapeada (etapa 18) em vez do erro técnico genérico', async () => {
    vi.mocked(invokeEdge).mockResolvedValueOnce({
      data: null,
      error: { message: 'HTTP 402', status: 402, name: 'unknown', request_id: 'r1' },
      requestId: 'r1',
    });
    render(<KitAIPromptDialog onApply={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /montar com ia/i }));
    fireEvent.change(screen.getByLabelText(/o que você deseja/i), {
      target: { value: 'Kit de boas-vindas sustentável para novos colaboradores.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /gerar sugestões/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Créditos de IA esgotados. Fale com o financeiro para renovar.',
      ),
    );
  });
});

describe('mapKitAiErrorMessage — 3 erros de negócio (etapa 18)', () => {
  it('quota: HTTP 402 → sem créditos', () => {
    expect(mapKitAiErrorMessage(402, 'unknown')).toBe(
      'Créditos de IA esgotados. Fale com o financeiro para renovar.',
    );
  });

  it('sem chave: body.error === ai_not_configured (HTTP 503) → fale com o TI', () => {
    expect(mapKitAiErrorMessage(503, 'server', 'ai_not_configured')).toBe(
      'IA não configurada neste ambiente. Fale com o TI.',
    );
  });

  it('rate-limit: HTTP 429 → tente novamente em 1 minuto', () => {
    expect(mapKitAiErrorMessage(429, 'ratelimit')).toBe(
      'Muitas tentativas em pouco tempo. Tente novamente em 1 minuto.',
    );
  });

  it('demora: timeout do navegador ou 504 da edge não vira "muitas tentativas"', () => {
    const expected = 'A IA demorou para responder. Tente gerar novamente.';
    expect(mapKitAiErrorMessage(0, 'timeout')).toBe(expected);
    // Timeout de 20s no gateway de IA (kit-ai-builder/index.ts) devolve 504.
    expect(mapKitAiErrorMessage(504, 'server')).toBe(expected);
  });

  it('sessão expirada e perfil sem acesso têm mensagem própria', () => {
    expect(mapKitAiErrorMessage(401, 'credential')).toBe(
      'Sua sessão expirou. Entre novamente para gerar sugestões.',
    );
    expect(mapKitAiErrorMessage(403, 'credential')).toBe(
      'Seu perfil não tem acesso à IA do Kit Maker.',
    );
  });

  it('provider indisponível: HTTP 503 sem código → serviço temporariamente indisponível', () => {
    // Circuit breaker aberto devolve 503 sem ai_not_configured — não é rate-limit.
    expect(mapKitAiErrorMessage(503, 'server')).toBe(
      'Serviço temporariamente indisponível. Tente novamente em alguns minutos.',
    );
  });

  it('mantém o fallback genérico para erros não mapeados', () => {
    expect(mapKitAiErrorMessage(500, 'server')).toBe('Erro ao gerar sugestão. Tente novamente.');
  });
});

describe('KitAIPromptDialog derived presentation helpers', () => {
  it('builds a descriptive title from style and audience, numbering repeats', () => {
    expect(buildAlternativeTitle('Executivo', 'Clientes VIP', 0, 1)).toBe(
      'Kit Executivo Clientes VIP',
    );
    expect(buildAlternativeTitle('Executivo', 'Clientes VIP', 1, 3)).toBe(
      'Kit Executivo Clientes VIP — Alternativa 2',
    );
    expect(buildAlternativeTitle('', '', 0, 1)).toBe('Kit sugerido');
  });

  it('builds a one-sentence recap only from fields the user actually chose', () => {
    expect(buildBriefDescription('Colaboradores', 'Até R$ 150', 'Executivo')).toBe(
      'Sugestão para colaboradores, estilo executivo, até r$ 150.',
    );
    expect(buildBriefDescription('', '', '')).toBe('');
  });
});
