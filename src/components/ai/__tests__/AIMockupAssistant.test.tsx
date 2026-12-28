import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest';

vi.mock('framer-motion', () => {
  const Div = ({
    children,
    className,
  }: {
    children?: ReactNode;
    className?: string;
    [key: string]: unknown;
  }) => <div className={className}>{children}</div>;
  return {
    m: { div: Div },
    AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  };
});

const invokeEdge = vi.fn();
vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: (...args: unknown[]) => invokeEdge(...args),
}));

import { AIMockupAssistant } from '../AIMockupAssistant';

beforeEach(() => {
  invokeEdge.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

async function openAssistant(props: Parameters<typeof AIMockupAssistant>[0] = {}) {
  const user = userEvent.setup();
  render(<AIMockupAssistant {...props} />);
  await user.click(screen.getByRole('button'));
  return user;
}

describe('AIMockupAssistant — texto livre responde pela edge mockup-assistant', () => {
  it('em produção o campo de texto livre continua disponível', async () => {
    vi.stubEnv('DEV', false);
    await openAssistant();

    expect(screen.getByPlaceholderText('Pergunte sobre o mockup...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar pergunta' })).toBeInTheDocument();
  });

  it('envia a pergunta com o contexto da tela e mostra a resposta da IA', async () => {
    invokeEdge.mockResolvedValue({
      data: { answer: 'Centralize a logo na faixa superior.' },
      error: null,
      requestId: 'r',
    });

    const user = await openAssistant({ productName: 'Caneca', techniqueName: 'Laser' });
    await user.type(screen.getByPlaceholderText('Pergunte sobre o mockup...'), 'Onde coloco?');
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));

    await waitFor(() =>
      expect(screen.getByText('Centralize a logo na faixa superior.')).toBeInTheDocument(),
    );

    const [fnName, options] = invokeEdge.mock.calls[0];
    expect(fnName).toBe('mockup-assistant');
    expect(options.body).toMatchObject({
      message: 'Onde coloco?',
      context: { productName: 'Caneca', techniqueName: 'Laser' },
    });
  });

  it('falha da IA mostra aviso honesto, não conteúdo fixo de "em desenvolvimento"', async () => {
    invokeEdge.mockResolvedValue({
      data: null,
      error: { message: 'upstream 502' },
      requestId: 'r',
    });

    const user = await openAssistant();
    await user.type(screen.getByPlaceholderText('Pergunte sobre o mockup...'), 'Oi');
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));

    await waitFor(() =>
      expect(screen.getByText(/Não consegui falar com o assistente agora/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/está em desenvolvimento/)).not.toBeInTheDocument();
  });

  it('ações rápidas continuam com a dica local, sem chamar a IA', async () => {
    const user = await openAssistant();
    await user.click(screen.getByRole('button', { name: /Melhor posição/ }));

    expect(screen.getByText(/Posicione a logo no centro-alto/)).toBeInTheDocument();
    expect(invokeEdge).not.toHaveBeenCalled();
  });

  it('com logo na tela, o botão entrega a posição central ao editor', async () => {
    const onApplySuggestion = vi.fn();
    const user = await openAssistant({ hasLogo: true, onApplySuggestion });
    await user.click(screen.getByRole('button', { name: /Melhor posição/ }));
    await user.click(screen.getByRole('button', { name: /Centralizar logo/ }));

    expect(onApplySuggestion).toHaveBeenCalledWith({ position: { x: 50, y: 50 } });
  });

  it('sem logo não há o que aplicar e o botão não aparece', async () => {
    const user = await openAssistant({ hasLogo: false, onApplySuggestion: vi.fn() });
    await user.click(screen.getByRole('button', { name: /Melhor posição/ }));

    expect(screen.queryByRole('button', { name: /Centralizar logo/ })).not.toBeInTheDocument();
  });
});
