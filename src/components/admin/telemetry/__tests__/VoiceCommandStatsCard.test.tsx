import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a) },
}));

import {
  parseVoiceCommandStats,
  useVoiceCommandStats,
  voicePct,
} from '@/pages/admin/telemetry/useVoiceCommandStats';
import { VoiceCommandStatsCard } from '../VoiceCommandStatsCard';

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => rpc.mockReset());

describe('helpers', () => {
  it('parseVoiceCommandStats tolera nulo e lixo', () => {
    expect(parseVoiceCommandStats(null)).toEqual({ total: 0, success: 0, failed: 0 });
    expect(parseVoiceCommandStats({ total: 10, success: '7', failed: 3 })).toEqual({
      total: 10,
      success: 7,
      failed: 3,
    });
  });

  it('voicePct arredonda e evita divisão por zero', () => {
    expect(voicePct(1, 3)).toBe(33.3);
    expect(voicePct(0, 0)).toBe(0);
  });
});

describe('useVoiceCommandStats', () => {
  it('chama a RPC com a janela escolhida', async () => {
    rpc.mockResolvedValue({ data: { total: 4, success: 3, failed: 1 }, error: null });
    const { result } = renderHook(() => useVoiceCommandStats(7), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('get_voice_command_stats', { _days: 7 });
    expect(result.current.data).toEqual({ total: 4, success: 3, failed: 1 });
  });
});

describe('VoiceCommandStatsCard', () => {
  it('mostra skeleton enquanto carrega', async () => {
    let release: (v: unknown) => void = () => {};
    rpc.mockReturnValue(new Promise((res) => {
      release = res;
    }));
    render(<VoiceCommandStatsCard />, { wrapper: wrapper() });
    expect(screen.getByTestId('voice-command-stats-loading')).toBeTruthy();
    release({ data: { total: 0, success: 0, failed: 0 }, error: null });
    expect(await screen.findByText('Nenhum comando de voz no período')).toBeTruthy();
  });

  it('mostra totais e percentuais', async () => {
    rpc.mockResolvedValue({ data: { total: 10, success: 8, failed: 2 }, error: null });
    render(<VoiceCommandStatsCard />, { wrapper: wrapper() });
    expect(await screen.findByText('80%')).toBeTruthy();
    expect(screen.getByText('20%')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('get_voice_command_stats', { _days: 30 });
  });

  it('mostra vazio', async () => {
    rpc.mockResolvedValue({ data: { total: 0, success: 0, failed: 0 }, error: null });
    render(<VoiceCommandStatsCard />, { wrapper: wrapper() });
    expect(await screen.findByText('Nenhum comando de voz no período')).toBeTruthy();
  });

  it('mostra erro com retry', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    render(<VoiceCommandStatsCard />, { wrapper: wrapper() });
    expect(await screen.findByText('Tentar de novo')).toBeTruthy();
  });
});
