/**
 * Testes Deno ao vivo que gravam dado recusam o projeto de produção.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recusarProducao } from '../../supabase/functions/_shared/live-test-guard.ts';

const FUNCTIONS = resolve(import.meta.dirname, '../../supabase/functions');

describe('recusarProducao', () => {
  it('aborta no projeto de produção e deixa passar o resto', () => {
    expect(() => recusarProducao('https://doufsxqlfjyuvxuezpln.supabase.co')).toThrow('produção');
    expect(() => recusarProducao('http://localhost:54321')).not.toThrow();
    expect(() => recusarProducao(undefined)).not.toThrow();
  });

  it.each([
    'webhook-inbound/integration_test.ts',
    'product-webhook/idempotency_test.ts',
    'mcp-keys-issue/rls-isolation.test.ts',
    'tests/step-up-role-revocation_test.ts',
  ])('%s chama a guarda', (arquivo) => {
    expect(readFileSync(resolve(FUNCTIONS, arquivo), 'utf8')).toContain('recusarProducao(');
  });
});
