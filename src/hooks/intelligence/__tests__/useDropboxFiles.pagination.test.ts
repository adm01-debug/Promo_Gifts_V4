/**
 * useDropboxFiles — paginacao (BUG-A19).
 *
 * A edge dropbox-list ja retornava cursor/has_more, mas o hook descartava esses
 * campos: pastas com mais de uma pagina apareciam truncadas em silencio.
 * Contratos validados:
 *  1. listFiles guarda cursor/has_more da primeira pagina.
 *  2. loadMore envia o cursor e ANEXA a proxima pagina (nao substitui).
 *  3. loadMore nao chama a edge quando has_more e false.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const invokeEdge = vi.fn();

vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: (...args: unknown[]) => invokeEdge(...args),
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { useDropboxFiles } from '../useDropboxFiles';

const page1 = {
  entries: [{ '.tag': 'file', id: 'a', name: 'a.png', path_lower: '/a.png', path_display: '/a.png' }],
  cursor: 'CURSOR-1',
  has_more: true,
};
const page2 = {
  entries: [{ '.tag': 'file', id: 'b', name: 'b.png', path_lower: '/b.png', path_display: '/b.png' }],
  cursor: 'CURSOR-2',
  has_more: false,
};

describe('useDropboxFiles pagination', () => {
  beforeEach(() => invokeEdge.mockReset());

  it('stores cursor/has_more and appends the next page', async () => {
    invokeEdge.mockResolvedValueOnce({ data: page1, error: null });
    const { result } = renderHook(() => useDropboxFiles());

    await act(async () => {
      await result.current.listFiles('');
    });

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.hasMore).toBe(true);

    invokeEdge.mockResolvedValueOnce({ data: page2, error: null });
    await act(async () => {
      await result.current.loadMore();
    });

    const secondCallBody = invokeEdge.mock.calls[1][1].body;
    expect(secondCallBody.cursor).toBe('CURSOR-1');
    expect(result.current.entries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(result.current.hasMore).toBe(false);
  });

  it('does not call the edge when there is no next page', async () => {
    invokeEdge.mockResolvedValueOnce({ data: page2, error: null });
    const { result } = renderHook(() => useDropboxFiles());

    await act(async () => {
      await result.current.listFiles('');
    });
    await waitFor(() => expect(result.current.hasMore).toBe(false));

    invokeEdge.mockClear();
    await act(async () => {
      await result.current.loadMore();
    });

    expect(invokeEdge).not.toHaveBeenCalled();
  });
});