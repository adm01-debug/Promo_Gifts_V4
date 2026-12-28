import { afterEach, describe, expect, it, vi } from 'vitest';

const PROJETO = 'doufsxqlfjyuvxuezpln';
const CANONICA = `https://${PROJETO}.supabase.co`;

/** O ambiente do CI usa URL de fachada; por isso cada caso fixa a variável antes de carregar. */
async function urlCom(env: string) {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', env);
  const { SUPABASE_URL } = await import('@/integrations/supabase/client');
  return SUPABASE_URL;
}

describe('Supabase Client Contract', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('sem variável de ambiente usa o projeto canônico', async () => {
    expect(await urlCom('')).toBe(CANONICA);
  });

  it.each([
    'https://pqpdolkaeqlyzpdpbizo.supabase.co',
    'https://hncgwjbzdajfdgtqgefe.supabase.co',
    'https://supabase.atomicabr.com.br',
  ])('URL de outro projeto (%s) é descartada em favor da canônica', async (errada) => {
    expect(await urlCom(errada)).toBe(CANONICA);
  });

  it.each([CANONICA, 'http://localhost:54321'])('%s é respeitada', async (certa) => {
    expect(await urlCom(certa)).toBe(certa);
  });
});
