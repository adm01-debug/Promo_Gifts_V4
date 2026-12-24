import { render, screen } from '@testing-library/react';
import type * as StatsModule from '@/hooks/admin/useVideoQueueStats';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hookState = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
  refetch: vi.fn(),
}));

vi.mock('@/hooks/admin/useVideoQueueStats', async (importOriginal) => {
  const actual = await importOriginal<typeof StatsModule>();
  return {
    ...actual,
    useVideoQueueStats: () => ({
      refetch: hookState.refetch,
      isFetching: false,
      ...hookState.value,
    }),
  };
});

import { VideoQueueStatsCard, buildQueueBadges } from '../VideoQueueStatsCard';

const stats = {
  total: 410,
  pending: 5,
  downloading: 2,
  uploading: 1,
  done: 3,
  linked: 390,
  errorCount: 0,
  productsLinked: 298,
};

beforeEach(() => {
  hookState.refetch.mockReset();
});

describe('buildQueueBadges', () => {
  it('gera os 7 contadores e só marca erro quando há falha', () => {
    expect(buildQueueBadges(stats)).toHaveLength(7);
    expect(buildQueueBadges(stats).find((b) => b.key === 'error')?.error).toBe(false);
    expect(
      buildQueueBadges({ ...stats, errorCount: 4 }).find((b) => b.key === 'error')?.error,
    ).toBe(true);
  });
});

describe('VideoQueueStatsCard', () => {
  it('carregando mostra skeleton', () => {
    hookState.value = { isLoading: true, isError: false, data: undefined };
    render(<VideoQueueStatsCard />);
    expect(screen.getByTestId('video-queue-stats-loading')).toBeInTheDocument();
  });

  it('erro mostra mensagem e "Tentar de novo" refaz a consulta', async () => {
    hookState.value = { isLoading: false, isError: true, data: undefined };
    render(<VideoQueueStatsCard />);
    await userEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(hookState.refetch).toHaveBeenCalledTimes(1);
  });

  it('fila vazia mostra "Nenhum vídeo na fila"', () => {
    hookState.value = {
      isLoading: false,
      isError: false,
      data: { ...stats, total: 0, productsLinked: 0 },
    };
    render(<VideoQueueStatsCard />);
    expect(screen.getByText(/Nenhum vídeo na fila/)).toBeInTheDocument();
  });

  it('com dados mostra os 7 selos e destaca erro > 0', () => {
    hookState.value = { isLoading: false, isError: false, data: { ...stats, errorCount: 9 } };
    render(<VideoQueueStatsCard />);
    expect(screen.getByTestId('video-queue-badge-pending')).toHaveTextContent('5');
    expect(screen.getByTestId('video-queue-badge-products')).toHaveTextContent('298');
    expect(screen.getByTestId('video-queue-badge-error').className).toMatch(/destructive/);
    expect(screen.getByTestId('video-queue-badge-pending').className).not.toMatch(/bg-destructive/);
  });
});
