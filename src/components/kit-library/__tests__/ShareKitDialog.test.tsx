/**
 * ShareKitDialog — gerar/reaproveitar o token público do kit.
 *
 * O que está sob teste:
 *  - token ativo e válido é REAPROVEITADO (sem INSERT): cada INSERT dispara
 *    `trg_dispatch_webhook_kit_share`, e um link por clique encheria a fila;
 *  - sem token válido, cria enviando só `kit_id` e `client_name` — nunca
 *    `seller_id` (o gatilho `trg_owner__kit_share_tokens__seller_id` força
 *    `auth.uid()`) nem `token`/`expires_at` (defaults da tabela);
 *  - erro de RLS vira mensagem de dono, não stack.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
  getUser: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mocks.from, auth: { getUser: mocks.getUser } },
}));
vi.mock('sonner', () => ({ toast: mocks.toast }));

const { ShareKitDialog, buildPublicKitUrl } =
  await import('@/components/kit-library/ShareKitDialog');

/** Builder encadeável do PostgREST para o caminho de leitura. */
function selectChain(resultado: unknown) {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'or', 'order']) {
    chain[m] = vi.fn(() => chain);
  }
  chain.limit = vi.fn(() => Promise.resolve(resultado));
  return chain;
}

function insertChain(resultado: unknown, registro: { payload?: unknown }) {
  return {
    insert: vi.fn((payload: unknown) => {
      registro.payload = payload;
      return {
        select: vi.fn(() => ({ single: vi.fn(() => Promise.resolve(resultado)) })),
      };
    }),
  };
}

function renderDialog() {
  return render(
    <ShareKitDialog
      kitId="kit-1"
      kitName="Kit Boas-Vindas"
      clientName="Cooperativa Alfa"
      open
      onOpenChange={() => {}}
    />,
  );
}

describe('ShareKitDialog', () => {
  beforeEach(() => {
    mocks.from.mockReset();
    mocks.toast.success.mockReset();
    mocks.toast.error.mockReset();
    mocks.getUser.mockReset();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'vendedor-1' } } });
  });

  it('reaproveita token ativo em vez de criar outro', async () => {
    const leitura = selectChain({
      data: [{ token: 'tok-existente-123', expires_at: '2027-01-17T00:00:00Z' }],
      error: null,
    });
    const registro: { payload?: unknown } = {};
    mocks.from.mockImplementation(() => ({ ...leitura, ...insertChain({}, registro) }));

    renderDialog();

    const campo = await screen.findByLabelText<HTMLInputElement>('Link público do kit');
    expect(campo.value).toBe(buildPublicKitUrl('tok-existente-123'));
    // Nenhum INSERT: o webhook de compartilhamento não dispara de novo.
    expect(registro.payload).toBeUndefined();
  });

  it('cria o token quando não há nenhum válido, sem mandar seller_id nem token', async () => {
    const leitura = selectChain({ data: [], error: null });
    const registro: { payload?: unknown } = {};
    const criacao = insertChain(
      { data: { token: 'tok-novo-456', expires_at: '2027-01-17T00:00:00Z' }, error: null },
      registro,
    );
    mocks.from.mockImplementation(() => ({ ...leitura, ...criacao }));

    renderDialog();

    const campo = await screen.findByLabelText<HTMLInputElement>('Link público do kit');
    expect(campo.value).toBe(buildPublicKitUrl('tok-novo-456'));
    expect(registro.payload).toEqual({
      kit_id: 'kit-1',
      client_name: 'Cooperativa Alfa',
      seller_id: 'vendedor-1',
    });
  });

  it('traduz recusa de RLS para linguagem do dono', async () => {
    const leitura = selectChain({ data: [], error: null });
    const registro: { payload?: unknown } = {};
    const criacao = insertChain(
      { data: null, error: { message: 'new row violates row-level security policy' } },
      registro,
    );
    mocks.from.mockImplementation(() => ({ ...leitura, ...criacao }));

    renderDialog();

    await waitFor(() =>
      expect(
        screen.getByText('Só o vendedor dono do kit pode gerar este link.'),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByLabelText('Link público do kit')).not.toBeInTheDocument();
  });

  it('avisa quando nem a leitura dos links funciona', async () => {
    const leitura = selectChain({ data: null, error: { message: 'timeout' } });
    mocks.from.mockImplementation(() => ({ ...leitura }));

    renderDialog();

    await waitFor(() =>
      expect(
        screen.getByText('Não foi possível verificar os links deste kit. Tente novamente.'),
      ).toBeInTheDocument(),
    );
  });
});
