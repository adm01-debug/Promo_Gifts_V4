import { describe, expect, it, vi, beforeEach } from 'vitest';

const { rpcMock, toastError, toastSuccess, logRlsDenialMock, loggerError } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  logRlsDenialMock: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: rpcMock } }));
vi.mock('sonner', () => ({ toast: { error: toastError, success: toastSuccess } }));
vi.mock('@/lib/security/rls-denial-logger', () => ({ logRlsDenial: logRlsDenialMock }));
vi.mock('@/lib/logger', () => ({
  logger: { error: loggerError, warn: vi.fn(), info: vi.fn() },
}));

import { createRespondToApproval } from '../discountApprovalResponder';

const user = { id: 'u1' };

function makeResponder() {
  const invalidateWidget = vi.fn();
  return { respond: createRespondToApproval({ user, invalidateWidget }), invalidateWidget };
}

describe('createRespondToApproval', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    toastError.mockClear();
    toastSuccess.mockClear();
    logRlsDenialMock.mockReset();
    loggerError.mockClear();
  });

  it('sem usuario nao chama a RPC', async () => {
    const respond = createRespondToApproval({ user: null, invalidateWidget: vi.fn() });
    expect(await respond('r1', true, undefined, 3)).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('sem versao lida barra antes da viagem (janela do duplo clique)', async () => {
    const { respond } = makeResponder();
    expect(await respond('r1', true)).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(toastError.mock.calls[0][0]).toContain('Recarregue a fila');
  });

  it('aprovacao vai para a RPC com a versao lida e invalida o widget', async () => {
    rpcMock.mockResolvedValue({ error: null });
    const { respond, invalidateWidget } = makeResponder();
    expect(await respond('r1', true, '  ok  ', 7)).toBe(true);
    const [fn, args] = rpcMock.mock.calls[0];
    expect(fn).toBe('respond_discount_approval_transactional');
    expect(args).toMatchObject({
      _request_id: 'r1',
      _approved: true,
      _admin_notes: 'ok',
      _expected_version: 7,
    });
    expect(toastSuccess).toHaveBeenCalledWith('Desconto aprovado!');
    expect(invalidateWidget).toHaveBeenCalledTimes(1);
  });

  it('rejeicao sem notas manda undefined no lugar de string vazia', async () => {
    rpcMock.mockResolvedValue({ error: null });
    const { respond } = makeResponder();
    expect(await respond('r1', false, '   ', 2)).toBe(true);
    expect(rpcMock.mock.calls[0][1]._admin_notes).toBeUndefined();
    expect(toastSuccess).toHaveBeenCalledWith('Desconto rejeitado');
  });

  it('corrida 40001 explica que a solicitacao mudou e registra a negativa', async () => {
    const error = { code: '40001', message: 'version mismatch' };
    rpcMock.mockResolvedValue({ error });
    const { respond, invalidateWidget } = makeResponder();
    expect(await respond('r1', true, undefined, 1)).toBe(false);
    expect(logRlsDenialMock).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ targetId: 'r1' }),
    );
    expect(toastError.mock.calls[0][0]).toContain('mudou durante a decis');
    expect(invalidateWidget).not.toHaveBeenCalled();
  });

  it('corrida PT409 (codigo novo do banco) tambem explica que a solicitacao mudou', async () => {
    const error = { code: 'PT409', message: 'version mismatch' };
    rpcMock.mockResolvedValue({ error });
    const { respond, invalidateWidget } = makeResponder();
    expect(await respond('r1', true, undefined, 1)).toBe(false);
    expect(toastError.mock.calls[0][0]).toContain('mudou durante a decis');
    expect(invalidateWidget).not.toHaveBeenCalled();
  });

  it('mudanca no orcamento (23514 snapshot) tem mensagem propria', async () => {
    rpcMock.mockResolvedValue({ error: { code: '23514', message: 'snapshot divergente' } });
    const { respond } = makeResponder();
    expect(await respond('r1', true, undefined, 1)).toBe(false);
    expect(toastError.mock.calls[0][0]).toContain('Atualize a fila e solicite');
  });

  it('erro desconhecido cai na mensagem generica', async () => {
    rpcMock.mockResolvedValue({ error: { code: 'XX000', message: 'boom' } });
    const { respond } = makeResponder();
    expect(await respond('r1', true, undefined, 1)).toBe(false);
    expect(toastError.mock.calls[0][0]).toContain('Erro ao responder solicita');
    expect(loggerError).toHaveBeenCalled();
  });
});
