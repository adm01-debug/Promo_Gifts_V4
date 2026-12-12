/* eslint-disable @typescript-eslint/require-await */
/**
 * Behavioural tests for mockup-storage utilities.
 * Run: npx vitest run src/lib/__tests__/mockup-storage.test.ts
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const uploadCalls: Array<{ path: string; options: unknown }> = [];
let uploadError: unknown = null;

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn((path: string, _blob: unknown, options: unknown) => {
          uploadCalls.push({ path, options });
          return Promise.resolve({ data: { path }, error: uploadError });
        }),
        getPublicUrl: vi.fn((path: string) => ({
          data: { publicUrl: `https://storage.example.com/${path}` },
        })),
        // L131: bucket privado — upload devolve URL assinada, não pública.
        createSignedUrl: vi.fn((path: string) =>
          Promise.resolve({
            data: { signedUrl: `https://storage.example.com/object/sign/${path}?token=sig` },
            error: null,
          }),
        ),
        createSignedUrls: vi.fn((paths: string[]) =>
          Promise.resolve({
            data: paths.map((path) => ({
              path,
              signedUrl: `https://storage.example.com/object/sign/${path}?token=sig`,
              error: null,
            })),
            error: null,
          }),
        ),
      })),
    },
  },
}));

import {
  uploadLogoToStorage,
  downloadImageFromUrl,
  extractMockupStoragePath,
  signMockupAssetPaths,
  resolveMockupAssetUrl,
  MOCKUP_ASSET_SIGNED_URL_TTL_SECONDS,
} from '@/lib/mockup-storage';

// 1x1 transparent PNG
const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

beforeEach(() => {
  uploadCalls.length = 0;
  uploadError = null;
});

describe('uploadLogoToStorage', () => {
  it('uploads a data: URL and returns a SIGNED URL under {userId}/logos/', async () => {
    const url = await uploadLogoToStorage('user-42', PNG_DATA_URL, 'My Logo!');
    expect(url).toMatch(/^https:\/\/storage\.example\.com\/object\/sign\//);
    expect(uploadCalls).toHaveLength(1);
    expect(uploadCalls[0].path).toMatch(/^user-42\/logos\/\d+-My_Logo_\.png$/);
    expect(uploadCalls[0].options).toMatchObject({ contentType: 'image/png', upsert: false });
  });

  it('returns null for an input without base64 content', async () => {
    const url = await uploadLogoToStorage('user-42', 'not-a-data-url');
    expect(url).toBeNull();
    expect(uploadCalls).toHaveLength(0);
  });

  it('returns null when the storage upload errors', async () => {
    uploadError = { message: 'quota exceeded' };
    const url = await uploadLogoToStorage('user-42', PNG_DATA_URL);
    expect(url).toBeNull();
  });
});

describe('downloadImageFromUrl', () => {
  it('falls back to window.open when the fetch is not ok (BUG-07)', async () => {
    const openSpy = vi.fn();
    vi.stubGlobal('open', openSpy);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Response('not found', { status: 404 })),
    );

    await downloadImageFromUrl('https://cdn.example.com/missing.png', 'file.png');
    expect(openSpy).toHaveBeenCalledWith('https://cdn.example.com/missing.png', '_blank');

    vi.unstubAllGlobals();
  });
});

describe('L131 — caminho x URL do bucket privado', () => {
  it('extrai o caminho de URL pública legada, URL assinada e do próprio caminho', () => {
    expect(
      extractMockupStoragePath(
        'https://x.supabase.co/storage/v1/object/public/mockup-assets/u1/logos/a.png',
      ),
    ).toBe('u1/logos/a.png');
    expect(
      extractMockupStoragePath(
        'https://x.supabase.co/storage/v1/object/sign/mockup-assets/u1/logos/a.png?token=abc',
      ),
    ).toBe('u1/logos/a.png');
    expect(extractMockupStoragePath('u1/mockup-layouts/layout-1.jpg')).toBe(
      'u1/mockup-layouts/layout-1.jpg',
    );
  });

  it('devolve null para URL externa, data: e vazio', () => {
    expect(extractMockupStoragePath('https://cdn.outro.com/a.png')).toBeNull();
    expect(extractMockupStoragePath('data:image/png;base64,AAA')).toBeNull();
    expect(extractMockupStoragePath(null)).toBeNull();
    expect(extractMockupStoragePath('  ')).toBeNull();
  });

  it('assina cada caminho uma única vez, mesmo repetido', async () => {
    const signed = await signMockupAssetPaths(['u1/a.png', 'u1/a.png', 'u1/b.png']);
    expect(signed.get('u1/a.png')).toContain('token=sig');
    expect(signed.get('u1/b.png')).toContain('token=sig');
    expect(signed.size).toBe(2);
  });

  it('resolve caminho para URL assinada e mantém URL externa intacta', async () => {
    expect(await resolveMockupAssetUrl('u1/logos/a.png')).toContain('/object/sign/u1/logos/a.png');
    expect(await resolveMockupAssetUrl('https://cdn.outro.com/a.png')).toBe(
      'https://cdn.outro.com/a.png',
    );
  });

  it('TTL do link compartilhado é de 7 dias', () => {
    expect(MOCKUP_ASSET_SIGNED_URL_TTL_SECONDS).toBe(60 * 60 * 24 * 7);
  });
});
