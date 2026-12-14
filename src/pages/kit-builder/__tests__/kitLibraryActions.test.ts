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

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => chain },
}));

const { deleteOwnKit, setOwnKitStatus, setOwnKitFavorite } = await import(
  '@/pages/kit-builder/KitLibraryPage'
);

describe('acoes da biblioteca de kits', () => {
  beforeEach(() => {
    result.data = [];
    result.error = null;
  });

  it.each([
    ['excluir', () => deleteOwnKit('u1', 'k1')],
    ['arquivar', () => setOwnKitStatus('u1', 'k1', 'archived')],
    ['favoritar', () => setOwnKitFavorite('u1', 'k1', true)],
  ])('%s avisa quando nenhuma linha foi afetada', async (_nome, call) => {
    result.data = [];
    await expect(call()).rejects.toThrow(/n.o existe mais/i);
  });

  it.each([
    ['excluir', () => deleteOwnKit('u1', 'k1')],
    ['arquivar', () => setOwnKitStatus('u1', 'k1', 'archived')],
    ['favoritar', () => setOwnKitFavorite('u1', 'k1', true)],
  ])('%s conclui quando a linha foi afetada', async (_nome, call) => {
    result.data = [{ id: 'k1' }];
    await expect(call()).resolves.toBeUndefined();
  });
});
