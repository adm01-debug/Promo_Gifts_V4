import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));

import {
  ReapplyForbiddenError,
  reapplyAllProductTags,
} from '../useReapplyTags';

beforeEach(() => rpcMock.mockReset());

describe('reapplyAllProductTags', () => {
  it('pagina por last_id e soma os totais até o lote vir incompleto', async () => {
    rpcMock
      .mockResolvedValueOnce({ data: { processed: 2, tags_added: 3, errors: 0, last_id: 'a' }, error: null })
      .mockResolvedValueOnce({ data: { processed: 2, tags_added: 1, errors: 1, last_id: 'b' }, error: null })
      .mockResolvedValueOnce({ data: { processed: 1, tags_added: 4, errors: 0, last_id: 'c' }, error: null });

    const onProgress = vi.fn();
    const result = await reapplyAllProductTags(onProgress, { batchSize: 2 });

    expect(result).toEqual({ processed: 5, tagsAdded: 8, errors: 1, batches: 3 });
    expect(rpcMock).toHaveBeenCalledTimes(3);
    expect(rpcMock).toHaveBeenNthCalledWith(1, 'fn_admin_reapply_product_tags', {
      p_limit: 2,
      p_after_id: null,
      p_only_empty: false,
    });
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'fn_admin_reapply_product_tags', {
      p_limit: 2,
      p_after_id: 'a',
      p_only_empty: false,
    });
    expect(onProgress).toHaveBeenCalledTimes(3);
  });

  it('para quando last_id vem nulo', async () => {
    rpcMock.mockResolvedValueOnce({
      data: { processed: 0, tags_added: 0, errors: 0, last_id: null },
      error: null,
    });
    const result = await reapplyAllProductTags(undefined, { batchSize: 2 });
    expect(result.batches).toBe(1);
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('traduz o erro 42501 em ReapplyForbiddenError', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'negado' } });
    await expect(reapplyAllProductTags()).rejects.toBeInstanceOf(ReapplyForbiddenError);
  });

  it('propaga outros erros', async () => {
    const boom = { code: 'XX000', message: 'falhou' };
    rpcMock.mockResolvedValueOnce({ data: null, error: boom });
    await expect(reapplyAllProductTags()).rejects.toBe(boom);
  });
});
