import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { EdgeResponseContractError, zodValidator } from '@/lib/edge/zodValidator';

const schema = z.object({ allowed: z.boolean(), reason: z.string() });

describe('zodValidator', () => {
  it('devolve o corpo parseado quando o formato bate', () => {
    const validate = zodValidator(schema);
    expect(validate({ allowed: true, reason: 'ok', extra: 'ignorado' })).toEqual({
      allowed: true,
      reason: 'ok',
    });
  });

  it('lança EdgeResponseContractError com o caminho da primeira violação', () => {
    const validate = zodValidator(schema);
    expect(() => validate({ allowed: 'sim', reason: 'ok' })).toThrow(EdgeResponseContractError);
    try {
      validate({ allowed: 'sim', reason: 'ok' });
    } catch (err) {
      expect((err as EdgeResponseContractError).path).toBe('allowed');
    }
  });

  it('corpo nulo/ausente também viola o contrato', () => {
    const validate = zodValidator(schema);
    expect(() => validate(null)).toThrow(EdgeResponseContractError);
  });
});
