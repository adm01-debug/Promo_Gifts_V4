import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const resolveStorageAssetUrl = vi.fn();

vi.mock('@/lib/storage-assets', () => ({
  AVATARS_BUCKET: 'avatars',
  resolveStorageAssetUrl: (...args: unknown[]) => resolveStorageAssetUrl(...args),
}));

import { useAvatarUrl } from '@/hooks/useAvatarUrl';

beforeEach(() => {
  resolveStorageAssetUrl.mockReset();
});

describe('useAvatarUrl', () => {
  it('assina o caminho gravado no bucket privado', async () => {
    resolveStorageAssetUrl.mockResolvedValue('https://signed/avatar.png');

    const { result } = renderHook(() =>
      useAvatarUrl('u1/avatar.png', 'https://legacy/public/avatar.png'),
    );

    await waitFor(() => expect(result.current).toBe('https://signed/avatar.png'));
    expect(resolveStorageAssetUrl).toHaveBeenCalledWith({ path: 'u1/avatar.png' }, 'avatars');
  });

  it('mantém a URL legada quando não há caminho', async () => {
    const { result } = renderHook(() => useAvatarUrl(null, 'https://legacy/public/avatar.png'));

    await waitFor(() => expect(result.current).toBe('https://legacy/public/avatar.png'));
    expect(resolveStorageAssetUrl).not.toHaveBeenCalled();
  });

  it('cai na URL legada quando a assinatura falha', async () => {
    resolveStorageAssetUrl.mockResolvedValue(null);

    const { result } = renderHook(() =>
      useAvatarUrl('u1/avatar.png', 'https://legacy/public/avatar.png'),
    );

    await waitFor(() => expect(result.current).toBe('https://legacy/public/avatar.png'));
  });
});