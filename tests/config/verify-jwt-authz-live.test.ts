import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  expectedAnonStatuses,
  funcoesSemJwtNoGateway,
  VERIFY_JWT_FALSE,
} from '../edge-functions/live/_authz';

describe('harness live — quem atende sem JWT vem do config.toml', () => {
  it('só entra função com verify_jwt = false na própria seção', () => {
    const toml = [
      '[functions.aberta]',
      'verify_jwt = false',
      '[functions.fechada]',
      'verify_jwt = true',
      '[functions.sem-chave]',
      '[auth]',
      'verify_jwt = false',
    ].join('\n');
    expect([...funcoesSemJwtNoGateway(toml)]).toEqual(['aberta']);
  });

  it('a lista real cobre funções que existem e muda a expectativa da chamada anônima', () => {
    const pastas = new Set(readdirSync('supabase/functions'));
    expect(VERIFY_JWT_FALSE.size).toBeGreaterThan(30);
    expect([...VERIFY_JWT_FALSE].filter((f) => !pastas.has(f) && f !== 'mcp-server')).toEqual([]);
    for (const fn of VERIFY_JWT_FALSE) expect(expectedAnonStatuses(fn).mode, fn).toBe('reach');
    expect(VERIFY_JWT_FALSE.has('force-global-logout')).toBe(false);
  });
});
