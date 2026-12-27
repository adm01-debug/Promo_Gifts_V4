import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
  SUPABASE_URL: 'http://localhost',
  SUPABASE_PUBLISHABLE_KEY: 'chave-de-teste',
}));

import { materialService } from '@/services/materialService';

describe('materialService — resposta ilegível', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('falha em vez de responder "nenhum material"', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>erro</html>', { status: 200 })),
    );

    await expect(materialService.getGroups()).rejects.toThrow('Erro ao buscar materiais');
  });
});
