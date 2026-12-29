/**
 * Tela ↔ edge: o corpo que o assistente monta passa pelo handler real da
 * `mockup-assistant` (validação Zod inclusa). Só as fronteiras da edge são simuladas.
 */
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { AIMockupAssistant } from '../AIMockupAssistant';

const h = vi.hoisted(() => {
  const state = {
    handler: null as null | ((req: Request) => Promise<Response>),
    prompts: [] as string[],
  };
  Reflect.set(globalThis, 'Deno', {
    env: { get: () => undefined },
    serve: (fn: (req: Request) => Promise<Response>) => {
      state.handler = fn;
    },
  });
  return state;
});

vi.mock('framer-motion', () => {
  const Div = ({ children, className }: { children?: ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  );
  return {
    m: { div: Div },
    AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  };
});

vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: async (name: string, options: { body: unknown }) => {
    await import('../../../../supabase/functions/mockup-assistant/index.ts');
    const res = await h.handler?.(
      new Request(`https://edge.test/functions/v1/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' },
        body: JSON.stringify(options.body),
      }),
    );
    const data: unknown = await res?.json();
    return res?.ok
      ? { data, error: null }
      : { data: null, error: { message: String(res?.status) } };
  },
}));

vi.mock('../../../../supabase/functions/_shared/auth.ts', () => ({
  authenticateRequest: async () => ({ userId: 'u1', userRole: 'vendedor' }),
}));
vi.mock('../../../../supabase/functions/_shared/rate-limiter.ts', () => ({
  rateLimiters: { ai: {} },
  applyRateLimit: async () => null,
}));
vi.mock('../../../../supabase/functions/_shared/ai-router/index.ts', () => ({
  callAiForFunction: async (opts: unknown) => {
    h.prompts.push(JSON.stringify(opts));
    return { content: `Resposta ${h.prompts.length}`, used_model_name: 'deepseek-flash' };
  },
}));
vi.mock('../../../../supabase/functions/_shared/ai-usage.ts', () => ({
  QuotaExceededError: class extends Error {},
}));

describe('assistente de mockup — tela e edge', () => {
  it('a segunda pergunta, com histórico, é aceita pela edge e a resposta aparece', async () => {
    const user = userEvent.setup();
    render(<AIMockupAssistant productName="Caneca" techniqueName="Laser" hasLogo />);
    await user.click(screen.getByRole('button'));
    const field = screen.getByPlaceholderText('Pergunte sobre o mockup...');

    await user.type(field, 'Onde coloco a logo?');
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));
    expect(await screen.findByText('Resposta 1')).toBeInTheDocument();

    await user.type(field, 'E o tamanho?');
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));
    expect(await screen.findByText('Resposta 2')).toBeInTheDocument();

    expect(h.prompts[1]).toContain('Onde coloco a logo?');
    expect(h.prompts[1]).toContain('Caneca');
  });
});
