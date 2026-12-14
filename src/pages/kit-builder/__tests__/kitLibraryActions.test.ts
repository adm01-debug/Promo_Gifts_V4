import { describe, expect, it, vi, beforeEach } from 'vitest';

const result = vi.hoisted(() => ({ data: [] as { id: string }[] | null, error: null as unknown }));

const chain = vi.hoisted(() => {
  const c: Record<string, unknown> = {};
  const self = () => c;
  c.delete = self;
  c.update = self;
  c.insert = self;
  c.eq = self;
  c.select = self;
  c.single = self;
  c.then = (resolve: (v: unknown) => void) => resolve(result);
  return c;
});

const rpcCalls = vi.hoisted(() => [] as Array<{ fn: string; args: unknown }>);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => chain,
    rpc: (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      return Promise.resolve({ data: result.data, error: result.error });
    },
  },
}));

const { deleteOwnKit, setOwnKitStatus, setOwnKitFavorite } = await import(
  '@/pages/kit-builder/KitLibraryPage'
);

describe('acoes da biblioteca de kits', () => {
  beforeEach(() => {
    result.data = [];
    result.error = null;
    rpcCalls.length = 0;
  });

  it.each([
    ['excluir', () => deleteOwnKit('u1', 'k1')],
    ['arquivar', () => setOwnKitStatus('u1', 'k1', 'archived')],
  ])('%s avisa quando nenhuma linha foi afetada', async (_nome, call) => {
    result.data = [];
    await expect(call()).rejects.toThrow(/n.o existe mais/i);
  });

  it.each([
    ['excluir', () => deleteOwnKit('u1', 'k1')],
    ['arquivar', () => setOwnKitStatus('u1', 'k1', 'archived')],
  ])('%s conclui quando a linha foi afetada', async (_nome, call) => {
    result.data = [{ id: 'k1' }];
    await expect(call()).resolves.toBeUndefined();
  });

  it('favoritar usa a RPC oficial, que libera o colaborador com permiss?o de edi??o', async () => {
    result.data = { id: 'k1' };
    await expect(setOwnKitFavorite('u1', 'k1', true)).resolves.toBeUndefined();
    expect(rpcCalls).toEqual([
      { fn: 'set_custom_kit_favorite', args: { _kit_id: 'k1', _is_favorite: true } },
    ]);
  });

  it('favoritar avisa quando a RPC recusa o kit (42501 = sem acesso)', async () => {
    result.error = { code: '42501', message: 'Kit not found or not accessible' };
    await expect(setOwnKitFavorite('u1', 'k1', true)).rejects.toThrow(/n.o existe mais/i);
  });
});
