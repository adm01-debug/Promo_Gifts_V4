import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { useKitProductParam } from '@/hooks/kit-builder/useKitPageSideEffects';

const dbInvoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));
vi.mock('@/hooks/kit-builder', () => ({ transformToKitItem: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

describe('?product= no montador de kit', () => {
  beforeEach(() => {
    dbInvoke.mockReset();
    vi.mocked(toast.error).mockReset();
  });

  it('avisa quando o produto não é encontrado', async () => {
    dbInvoke.mockResolvedValue({ records: [] });
    const addItem = vi.fn();
    renderHook(() => useKitProductParam('sumiu', null, addItem, vi.fn()));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Produto indisponível', expect.anything()),
    );
    expect(addItem).not.toHaveBeenCalled();
  });

  it('avisa quando a consulta falha', async () => {
    dbInvoke.mockRejectedValue(new Error('offline'));
    renderHook(() => useKitProductParam('p1', null, vi.fn(), vi.fn()));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Não foi possível carregar o produto',
        expect.anything(),
      ),
    );
  });

  it('não mistura o produto da URL em um rascunho recuperado', async () => {
    dbInvoke.mockResolvedValue({ records: [{ id: 'p1', name: 'Produto' }] });
    const addItem = vi.fn();
    renderHook(() => useKitProductParam('p1', null, addItem, vi.fn(), () => true));

    await waitFor(() => expect(dbInvoke).toHaveBeenCalled());
    await Promise.resolve();
    expect(addItem).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
