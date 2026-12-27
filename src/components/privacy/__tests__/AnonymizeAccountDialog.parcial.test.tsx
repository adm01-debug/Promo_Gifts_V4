import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnonymizeAccountDialog } from '../AnonymizeAccountDialog';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: invoke }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ signOut: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

function confirmar() {
  render(<AnonymizeAccountDialog open onOpenChange={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Frase de confirmação'), {
    target: { value: 'EXCLUIR MINHA CONTA' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Excluir meus dados' }));
}

describe('AnonymizeAccountDialog — resultado parcial', () => {
  beforeEach(() => vi.clearAllMocks());

  it('avisa o que não foi apagado e chama a exclusão uma vez só', async () => {
    invoke.mockResolvedValue({
      data: { wiped: { login_attempts: 'failed', sessions: 'partial', consents: 0 } },
      error: null,
    });
    confirmar();

    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(invoke.mock.calls[0]?.[1]).toMatchObject({ maxRetries: 1 });
  });

  it('em erro não garante que nada mudou', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    confirmar();

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(JSON.stringify(vi.mocked(toast.error).mock.calls)).not.toContain('Nada foi alterado');
  });
});
