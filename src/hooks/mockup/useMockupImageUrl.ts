import { useEffect, useState } from 'react';

import { MOCKUP_ASSETS_BUCKET, resolveStorageAssetUrl } from '@/lib/storage-assets';

/** Tempo mínimo que uma URL assinada vale para exibição em tela. */
const DISPLAY_TTL_SECONDS = 60 * 60;

interface MockupUrlsInput {
  layout_url?: string | null;
  layout_asset_path?: string | null;
  mockup_url?: string | null;
  asset_path?: string | null;
}

/**
 * Resolve URL de exibição das listas onde o mockup e o layout podem ser objetos
 * privados. A URL pública gravada em registros antigos continua valendo; registros
 * novos guardam o caminho (`layout_asset_path`/`asset_path`) e daqui sai uma URL
 * assinada. A chave do cache é estável por registro, então não assina em loop.
 */
const cache = new Map<string, string | null>();

export function useMockupImageUrl(mockup: MockupUrlsInput): string | null {
  const path = mockup.layout_asset_path ?? mockup.asset_path ?? null;
  const legacyUrl = mockup.layout_url ?? mockup.mockup_url ?? null;
  const key = path ?? legacyUrl;

  const [url, setUrl] = useState<string | null>(() =>
    key && !path ? legacyUrl : path ? (cache.get(path) ?? null) : null,
  );

  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    if (!path) {
      setUrl(legacyUrl);
      return;
    }
    const cachedUrl = cache.get(path);
    if (cachedUrl) {
      setUrl(cachedUrl);
      return;
    }
    let active = true;
    setUrl(null);
    void resolveStorageAssetUrl({ path }, MOCKUP_ASSETS_BUCKET, DISPLAY_TTL_SECONDS)
      .then((signed) => {
        const resolved = signed ?? legacyUrl ?? null;
        cache.set(path, resolved);
        if (active) setUrl(resolved);
      })
      .catch(() => {
        if (active) setUrl(legacyUrl);
      });
    return () => {
      active = false;
    };
  }, [key, path, legacyUrl]);

  return url;
}