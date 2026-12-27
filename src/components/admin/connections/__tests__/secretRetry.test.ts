import { describe, expect, it, vi } from 'vitest';
import { CancelledError, isRetryableSecretError, withRetryBackoff } from '../secretRetry';

const erro = (code: string, message: string) => ({ ok: false, error: { code, message } });

describe('nova tentativa ao gravar segredo', () => {
  it('erro de permissão ou valor inválido não é repetido', async () => {
    const gravar = vi.fn().mockResolvedValue(erro('forbidden', 'network'));

    await withRetryBackoff(gravar, { baseDelayMs: 1 });

    expect(gravar).toHaveBeenCalledOnce();
  });

  it('falha de rede repete até dar certo', async () => {
    const gravar = vi
      .fn()
      .mockResolvedValueOnce(erro('unexpected', 'Failed to fetch'))
      .mockResolvedValueOnce({ ok: true });

    await expect(withRetryBackoff(gravar, { baseDelayMs: 1 })).resolves.toEqual({ ok: true });
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  it('cancelado antes de começar não chama nada', async () => {
    const controller = new AbortController();
    controller.abort();
    const gravar = vi.fn();

    await expect(withRetryBackoff(gravar, { signal: controller.signal })).rejects.toBeInstanceOf(
      CancelledError,
    );
    expect(gravar).not.toHaveBeenCalled();
  });

  it('pedido abortado não é tratado como falha do servidor', () => {
    expect(isRetryableSecretError({ code: 'unexpected', message: 'aborted 503' })).toBe(false);
    expect(isRetryableSecretError({ code: 'db_error', message: '' })).toBe(true);
  });
});
