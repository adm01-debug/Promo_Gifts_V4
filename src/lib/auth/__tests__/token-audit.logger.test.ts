/**
 * `stripTokens` existia sem consumidor: o logger redigia por NOME de chave
 * (`token`, `password`), então um JWT embutido na mensagem de erro ou num
 * campo de texto livre ia inteiro para o console e para o monitoramento.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '@/lib/logger';

const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop';

describe('logger não deixa token vazar', () => {
  let spy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    spy.mockRestore();
  });

  it('redige o Bearer token que veio dentro da mensagem', () => {
    logger.error(`Falhou a chamada com Authorization: Bearer ${JWT}`);
    const entry = String(spy.mock.calls[0]?.[0]);
    expect(entry).not.toContain(JWT);
    expect(entry).toContain('Bearer [REDACTED]');
  });

  it('redige o JWT solto em um campo de texto livre', () => {
    logger.error('erro qualquer', { resposta: `token ${JWT} recusado` });
    const entry = String(spy.mock.calls[0]?.[0]);
    expect(entry).not.toContain(JWT);
    expect(entry).toContain('[JWT_REDACTED]');
  });
});
