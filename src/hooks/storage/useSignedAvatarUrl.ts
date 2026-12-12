import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

const AVATAR_BUCKET = 'avatars';
const SIGNED_URL_TTL_SECONDS = 3600;
const LEGACY_URL_RE = /^https?:\/\//i;

/**
 * ACH-AVATARS-PUBLIC-001: bucket "avatars" é privado desde 2026-12-10.
 * `avatar_url`/`author_avatar` agora guardam o storage path
 * ("<user_id>/avatar.<ext>"); linhas antigas podem ainda ter a URL pública
 * legada, repassada como veio (nenhum avatar existia em produção na
 * migração, mas o hook fica defensivo contra esse caso).
 */
export function useSignedAvatarUrl(avatarPath: string | null | undefined) {
  const { data, isLoading } = useQuery({
    queryKey: ['signed-avatar-url', avatarPath],
    queryFn: async () => {
      if (!avatarPath) return null;
      if (LEGACY_URL_RE.test(avatarPath)) return avatarPath;
      const { data: signed, error } = await supabase.storage
        .from(AVATAR_BUCKET)
        .createSignedUrl(avatarPath, SIGNED_URL_TTL_SECONDS);
      if (error || !signed?.signedUrl) {
        logger.warn('[useSignedAvatarUrl] Falha ao assinar avatar', { avatarPath, error });
        return null;
      }
      return signed.signedUrl;
    },
    enabled: !!avatarPath,
    staleTime: (SIGNED_URL_TTL_SECONDS - 60) * 1000,
    gcTime: SIGNED_URL_TTL_SECONDS * 1000,
  });

  return { signedUrl: data ?? null, isLoading: !!avatarPath && isLoading };
}
