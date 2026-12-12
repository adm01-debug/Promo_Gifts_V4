import { describe, it, expect, vi, beforeEach } from 'vitest';

const createSignedUrl = vi.fn();
const createSignedUrls = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: vi.fn(() => ({ createSignedUrl, createSignedUrls })),
    },
  },
}));

import {
  AVATARS_BUCKET,
  MOCKUP_ASSETS_BUCKET,
  resolveStorageAssetUrl,
  resolveStorageAssetUrls,
  storagePathFromPublicUrl,
} from '@/lib/storage-assets';

beforeEach(() => {
  createSignedUrl.mockReset();
  createSignedUrls.mockReset();
});

describe('storagePathFromPublicUrl', () => {
  it('extracts the object path from a public URL of the given bucket', () => {
    expect(
      storagePathFromPublicUrl(
        'https://xyz.supabase.co/storage/v1/object/public/mockup-assets/u1/mockups/a.png',
        MOCKUP_ASSETS_BUCKET,
      ),
    ).toBe('u1/mockups/a.png');
  });

  it('ignores signed URLs that carry a token', () => {
    expect(
      storagePathFromPublicUrl(
        'https://xyz.supabase.co/storage/v1/object/public/avatars/u1/avatar.png?t=1',
        AVATARS_BUCKET,
      ),
    ).toBe('u1/avatar.png');
  });

  it('returns null for URLs of another bucket and for non-URL values', () => {
    expect(
      storagePathFromPublicUrl(
        'https://xyz.supabase.co/storage/v1/object/public/avatars/u1/avatar.png',
        MOCKUP_ASSETS_BUCKET,
      ),
    ).toBeNull();
    expect(storagePathFromPublicUrl('u1/mockups/a.png', MOCKUP_ASSETS_BUCKET)).toBeNull();
    expect(storagePathFromPublicUrl(null, MOCKUP_ASSETS_BUCKET)).toBeNull();
  });
});

describe('resolveStorageAssetUrl', () => {
  it('signs the stored path instead of using the legacy public URL', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/a.png' }, error: null });

    const url = await resolveStorageAssetUrl(
      {
        path: 'u1/mockups/a.png',
        url: 'https://xyz.supabase.co/storage/v1/object/public/mockup-assets/u1/mockups/a.png',
      },
      MOCKUP_ASSETS_BUCKET,
    );

    expect(url).toBe('https://signed/a.png');
    expect(createSignedUrl).toHaveBeenCalledWith('u1/mockups/a.png', expect.any(Number));
  });

  it('falls back to the legacy URL when signing fails (no broken screen)', async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'denied' } });
    const legacy = 'https://xyz.supabase.co/storage/v1/object/public/mockup-assets/u1/a.png';

    const url = await resolveStorageAssetUrl(
      { path: 'u1/a.png', url: legacy },
      MOCKUP_ASSETS_BUCKET,
    );

    expect(url).toBe(legacy);
  });

  it('derives the path from a legacy URL when only the URL is known', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/old.png' }, error: null });

    const url = await resolveStorageAssetUrl(
      { url: 'https://xyz.supabase.co/storage/v1/object/public/avatars/u2/avatar.png' },
      AVATARS_BUCKET,
    );

    expect(createSignedUrl).toHaveBeenCalledWith('u2/avatar.png', expect.any(Number));
    expect(url).toBe('https://signed/old.png');
  });

  it('returns null when there is neither path nor URL', async () => {
    expect(await resolveStorageAssetUrl({}, MOCKUP_ASSETS_BUCKET)).toBeNull();
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});

describe('resolveStorageAssetUrls', () => {
  it('signs items in a single batch and keeps order', async () => {
    createSignedUrls.mockResolvedValue({
      data: [
        { path: 'u1/a.png', signedUrl: 'https://signed/a.png', error: null },
        { path: 'u1/b.png', signedUrl: null, error: 'denied' },
      ],
      error: null,
    });

    const urls = await resolveStorageAssetUrls(
      [{ path: 'u1/a.png' }, { path: 'u1/b.png', url: 'https://legacy/b.png' }],
      MOCKUP_ASSETS_BUCKET,
    );

    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(urls).toEqual(['https://signed/a.png', 'https://legacy/b.png']);
  });
});