import { describe, expect, it } from 'vitest';
import { summarizeBlockedAccess, type BlockedAccessRow } from '@/lib/security/blockedAccess';
import { sanitizeUrl } from '@/lib/security/sanitize';
import { isBadJwtError } from '@/lib/auth/session-recovery';

describe('hosts privados', () => {
  it('nome que começa com número não é endereço privado', () => {
    expect(sanitizeUrl('https://10.cdn.exemplo.com/logo.png')).toBeTruthy();
    expect(sanitizeUrl('https://10.0.0.5/logo.png')).toBeFalsy();
  });
});

describe('IPs distintos nos bloqueios', () => {
  it('não conta o marcador de IP desconhecido', () => {
    const row = (ip: string) =>
      ({
        ip_address: ip,
        email: null,
        created_at: '2026-12-27T10:00:00Z',
        block_reason: 'x',
      }) as BlockedAccessRow;

    expect(summarizeBlockedAccess([row('unknown'), row('1.1.1.1')], Date.now()).uniqueIps).toBe(1);
  });
});

describe('sessão inválida no formato do Auth', () => {
  it('reconhece msg e error_code', () => {
    expect(isBadJwtError({ code: 401, msg: 'invalid JWT: token is expired' })).toBe(true);
    expect(isBadJwtError({ error_code: 'bad_jwt', msg: 'x' })).toBe(true);
    expect(isBadJwtError({ msg: 'email not confirmed' })).toBe(false);
  });
});
