import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signMagicUpImages, storeMagicUpImage } from '@/hooks/intelligence/magicUpPersistence';

const storage = vi.hoisted(() => ({
  upload: vi.fn(),
  createSignedUrl: vi.fn(),
  createSignedUrls: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => storage } },
}));

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const signedUrl = (path: string) =>
  `https://x.supabase.co/storage/v1/object/sign/mockup-assets/${path}?token=t`;

describe('magicUpPersistence', () => {
  beforeEach(() => {
    storage.upload.mockReset().mockResolvedValue({ error: null });
    storage.createSignedUrl
      .mockReset()
      .mockImplementation((path: string) =>
        Promise.resolve({ data: { signedUrl: signedUrl(path) }, error: null }),
      );
    storage.createSignedUrls.mockReset().mockImplementation((paths: string[]) =>
      Promise.resolve({
        data: paths.map((path) => ({ path, signedUrl: signedUrl(path), error: null })),
        error: null,
      }),
    );
  });

  it('sobe a imagem na pasta do usuário e guarda o caminho, não o base64', async () => {
    const image = await storeMagicUpImage('user-1', PNG);

    expect(image.saved).toMatch(/^user-1\/magic-up\/\d+-criativo\.png$/);
    expect(image.url).toBe(signedUrl(image.saved));
    expect(storage.upload).toHaveBeenCalledTimes(1);
  });

  it('se o envio falha, mantém o data: para a imagem paga não se perder', async () => {
    storage.upload.mockResolvedValue({ error: new Error('quota') });

    expect(await storeMagicUpImage('user-1', PNG)).toEqual({ saved: PNG, url: PNG });
  });

  it('assina caminhos na leitura e deixa linhas antigas como estão', async () => {
    const rows = await signMagicUpImages([
      { generated_image_url: 'user-1/magic-up/1-criativo.png' },
      { generated_image_url: PNG },
    ]);

    expect(rows.map((row) => row.generated_image_url)).toEqual([
      signedUrl('user-1/magic-up/1-criativo.png'),
      PNG,
    ]);
  });
});
