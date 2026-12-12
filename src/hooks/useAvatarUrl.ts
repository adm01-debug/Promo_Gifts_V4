import { useEffect, useState } from 'react';

import { AVATARS_BUCKET, resolveStorageAssetUrl } from '@/lib/storage-assets';

/**
 * URL de exibição do avatar. O bucket `avatars` é privado desde 20261209104000:
 * o banco guarda o caminho (`profiles.avatar_path`) e a URL é assinada na leitura.
 * Registros antigos, que só têm `avatar_url`, continuam exibindo a URL gravada.
 */
export function useAvatarUrl(
  avatarPath?: string | null,
  legacyUrl?: string | null,
): string | null {
  const [url, setUrl] = useState<string | null>(() => legacyUrl ?? null);

  useEffect(() => {
    setUrl(legacyUrl ?? null);
    if (!avatarPath) return;
    let active = true;
    void resolveStorageAssetUrl({ path: avatarPath }, AVATARS_BUCKET)
      .then((signed) => {
        if (active) setUrl(signed ?? legacyUrl ?? null);
      })
      .catch(() => {
        if (active) setUrl(legacyUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [avatarPath, legacyUrl]);

  return url;
}