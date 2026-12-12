import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { parseStorageUrl, useStorageImageUrl } from '../signed-url';

const createSignedUrl = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: () => ({ createSignedUrl: (...a: unknown[]) => createSignedUrl(...(a as [])) }),
    },
  },
}));

const BASE = 'https://proj.supabase.co/storage/v1/object';

describe('parseStorageUrl', () => {
  it('extrai bucket e caminho de URL pública', () => {
    expect(parseStorageUrl(`${BASE}/public/personalization-images/verified/kit-maker/artwork/a.png`))
      .toEqual({ bucket: 'personalization-images', path: 'verified/kit-maker/artwork/a.png' });
  });

  it('ignora o token da query string', () => {
    expect(parseStorageUrl(`${BASE}/sign/art-files/quote/1.pdf?token=abc`))
      .toEqual({ bucket: 'art-files', path: 'quote/1.pdf' });
  });

  it('devolve null para URL que não é do Storage', () => {
    expect(parseStorageUrl('data:image/png;base64,AAA')).toBeNull();
    expect(parseStorageUrl('https://exemplo.com/a.png')).toBeNull();
    expect(parseStorageUrl(null)).toBeNull();
  });
});

describe('useStorageImageUrl', () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
  });

  it('assina a URL e devolve a versão que carrega', async () => {
    createSignedUrl.mockResolvedValue({
      data: { signedUrl: `${BASE}/sign/personalization-images/verified/x.png?token=t` },
      error: null,
    });
    const { result } = renderHook(() =>
      useStorageImageUrl(`${BASE}/public/personalization-images/verified/x.png`),
    );
    await waitFor(() => expect(result.current).toContain('token=t'));
    expect(createSignedUrl).toHaveBeenCalledWith('verified/x.png', expect.any(Number));
  });

  it('mantém a URL original quando a assinatura falha', async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'nope' } });
    const original = `${BASE}/public/personalization-images/verified/y.png`;
    const { result } = renderHook(() => useStorageImageUrl(original));
    await waitFor(() => expect(createSignedUrl).toHaveBeenCalled());
    expect(result.current).toBe(original);
  });

  it('não chama o Storage para URL que não é do Storage', () => {
    const { result } = renderHook(() => useStorageImageUrl('data:image/png;base64,AAA'));
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(result.current).toBe('data:image/png;base64,AAA');
  });
});
