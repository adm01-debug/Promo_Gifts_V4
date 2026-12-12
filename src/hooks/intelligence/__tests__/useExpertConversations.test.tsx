/**
 * useExpertConversations.saveMessage — grava via RPC expert_chat_send_message
 * (mensagem + updated_at numa chamada só; dono conferido no banco).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const rpc = vi.fn();
const from = vi.fn();
const loggerError = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a), from: (...a: unknown[]) => from(...a) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/lib/logger', () => ({
  logger: { error: (...a: unknown[]) => loggerError(...a), warn: vi.fn(), info: vi.fn() },
}));

import { useExpertConversations } from '../useExpertConversations';

describe('useExpertConversations.saveMessage', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
    loggerError.mockReset();
  });

  it('chama rpc expert_chat_send_message com os 3 argumentos e não escreve direto nas tabelas', async () => {
    rpc.mockResolvedValue({ data: 'msg-id', error: null });
    const { result } = renderHook(() => useExpertConversations());
    await act(async () => {
      await result.current.saveMessage('conv-1', 'user', 'olá');
    });
    expect(rpc).toHaveBeenCalledWith('expert_chat_send_message', {
      _conv_id: 'conv-1',
      _role: 'user',
      _content: 'olá',
    });
    expect(from).not.toHaveBeenCalled();
    expect(loggerError).not.toHaveBeenCalled();
  });

  it('erro da RPC é logado e não quebra o chat', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'Conversation not found or access denied' },
    });
    const { result } = renderHook(() => useExpertConversations());
    await act(async () => {
      await expect(
        result.current.saveMessage('conv-1', 'assistant', 'oi'),
      ).resolves.toBeUndefined();
    });
    expect(loggerError).toHaveBeenCalledTimes(1);
  });
});
