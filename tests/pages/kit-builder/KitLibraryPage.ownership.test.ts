import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({
  filters: [] as Array<[string, string]>,
  operations: [] as string[],
  rpc: [] as Array<{ fn: string; args: unknown }>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => {
      calls.rpc.push({ fn, args });
      return Promise.resolve({ data: { id: 'kit-1' }, error: null });
    },
    from: (table: string) => {
      calls.operations.push(table);
      return {
        select: () => ({
          eq: (column: string, value: string) => {
            calls.filters.push([column, value]);
            return { order: async () => ({ data: [], error: null }) };
          },
        }),
        delete: () => ({
          eq: (column: string, value: string) => {
            calls.filters.push([column, value]);
            return {
              eq: (ownerColumn: string, ownerId: string) => {
                calls.filters.push([ownerColumn, ownerId]);
                return { select: async () => ({ data: [{ id: value }], error: null }) };
              },
            };
          },
        }),
        update: () => ({
          eq: (column: string, value: string) => {
            calls.filters.push([column, value]);
            return {
              eq: (ownerColumn: string, ownerId: string) => {
                calls.filters.push([ownerColumn, ownerId]);
                return { select: async () => ({ data: [{ id: value }], error: null }) };
              },
            };
          },
        }),
      };
    },
  },
}));

import {
  deleteOwnKit,
  fetchOwnKits,
  matchesKitSearch,
  setOwnKitFavorite,
} from '@/pages/kit-builder/KitLibraryPage';

beforeEach(() => {
  calls.filters.length = 0;
  calls.operations.length = 0;
  calls.rpc.length = 0;
});

describe('Kit Library ownership boundary', () => {
  it('filtra Meus kits pelo usuário, mesmo se a RLS do coordenador lê outras contas', async () => {
    await fetchOwnKits('user-A');
    expect(calls.operations).toEqual(['custom_kits']);
    expect(calls.filters).toEqual([['user_id', 'user-A']]);
  });

  it('restringe a exclusão ao proprietário e bloqueia usuário ausente', async () => {
    await deleteOwnKit('user-A', 'kit-1');
    expect(calls.filters).toEqual([['id', 'kit-1'], ['user_id', 'user-A']]);
    await expect(deleteOwnKit('', 'kit-1')).rejects.toThrow('Não autenticado');
  });

  it('favorito passa pela RPC oficial, que decide dono x colaborador no banco', async () => {
    await setOwnKitFavorite('user-A', 'kit-1', true);
    expect(calls.filters).toEqual([]);
    expect(calls.rpc).toEqual([
      { fn: 'set_custom_kit_favorite', args: { _kit_id: 'kit-1', _is_favorite: true } },
    ]);
    await expect(setOwnKitFavorite('', 'kit-1', true)).rejects.toThrow('Não autenticado');
  });
});

describe('Kit Library — busca em Meus kits', () => {
  const kit = {
    name: 'Kit Verão',
    tag: 'evento',
    personalization_data: { __draft: { quoteClient: { client_name: 'Cooperativa Sul' } } },
  };

  it('acha por nome, etiqueta ou cliente do rascunho', () => {
    for (const q of ['verão', 'even', 'cooperativa']) expect(matchesKitSearch(kit, q)).toBe(true);
    expect(matchesKitSearch(kit, 'outro')).toBe(false);
    expect(matchesKitSearch({ ...kit, personalization_data: null }, 'cooperativa')).toBe(false);
  });
});
