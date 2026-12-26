import { describe, expect, it } from 'vitest';
import { accessDeniedCopy, readAccessDeniedReason } from './access-redirect';

describe('access-redirect', () => {
  it('le o motivo do state da rota protegida', () => {
    expect(readAccessDeniedReason({ accessDenied: { reason: 'unauthenticated' } })).toBe(
      'unauthenticated',
    );
    expect(readAccessDeniedReason({ accessDenied: { reason: 'insufficient_role' } })).toBe(
      'insufficient_role',
    );
  });

  it('ignora state ausente, vazio ou motivo desconhecido', () => {
    expect(readAccessDeniedReason(null)).toBeNull();
    expect(readAccessDeniedReason(undefined)).toBeNull();
    expect(readAccessDeniedReason({})).toBeNull();
    expect(readAccessDeniedReason({ accessDenied: { reason: 'hack' } })).toBeNull();
    expect(readAccessDeniedReason({ accessDenied: { reason: 42 } })).toBeNull();
  });

  it('produz texto acionavel para cada motivo', () => {
    expect(accessDeniedCopy('unauthenticated')).toMatch(/sessao|entr/i);
    expect(accessDeniedCopy('insufficient_role')).toMatch(/permiss/i);
    expect(accessDeniedCopy(null)).toBeNull();
  });
});
