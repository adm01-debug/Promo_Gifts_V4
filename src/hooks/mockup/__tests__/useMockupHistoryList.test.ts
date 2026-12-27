/** Falha na consulta do histórico é estado de erro, não "nenhum mockup". */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMockupHistoryList } from '../useMockupHistoryList';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock('@/hooks/mockup/mockupHistoryAdapter', () => ({
  fetchRecentMockupHistory: mocks.fetch,
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

describe('useMockupHistoryList', () => {
  beforeEach(() => vi.clearAllMocks());

  it('marca erro na falha e limpa ao tentar de novo com sucesso', async () => {
    mocks.fetch.mockRejectedValueOnce(new Error('rede'));
    const { result } = renderHook(() => useMockupHistoryList('user-1'));
    await waitFor(() => expect(result.current.historyError).toBe(true));
    expect(result.current.isLoadingHistory).toBe(false);

    mocks.fetch.mockResolvedValueOnce([{ id: 'm-1' }]);
    await act(async () => {
      await result.current.fetchHistory();
    });
    expect(result.current.historyError).toBe(false);
    expect(result.current.mockupHistory).toHaveLength(1);
  });

  it('sem usuário não consulta', () => {
    renderHook(() => useMockupHistoryList(undefined));
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
