import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

const BUCKET = 'personalization-images';
const SIGNED_URL_TTL_SECONDS = 3600;
const LEGACY_PUBLIC_URL_RE = /\/storage\/v1\/object\/public\/personalization-images\/(.+)$/;

/**
 * ACH-PERSONALIZATION-IMAGES-DEADLINK-001: "personalization-images" é bucket
 * privado desde a criação (nunca foi public=true) — mas `secure-upload`
 * devolvia getPublicUrl(), um link que o endpoint `/object/public/` do
 * Storage nunca serve para bucket privado (404 incondicional, autenticado ou
 * não). `area_image_url`/`artworkUrl` guardam esse link morto em linhas
 * antigas; uploads novos (pós-fix) guardam o storage path puro. Esta função
 * extrai o path de qualquer um dos dois formatos.
 */
export function extractPersonalizationImagePath(value: string): string {
  const match = LEGACY_PUBLIC_URL_RE.exec(value);
  return match?.[1] ?? value;
}

export async function signPersonalizationImageUrl(value: string | null | undefined) {
  if (!value) return null;
  const path = extractPersonalizationImagePath(value);
  const { data: signed, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !signed?.signedUrl) {
    logger.warn('[useSignedPersonalizationImageUrl] Falha ao assinar imagem', { path, error });
    return null;
  }
  return signed.signedUrl;
}

export async function signPersonalizationImageUrl(value: string | null | undefined) {
  if (!value) return null;
  const path = extractPersonalizationImagePath(value);
  const { data: signed, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !signed?.signedUrl) {
    logger.warn('[useSignedPersonalizationImageUrl] Falha ao assinar imagem', { path, error });
    return null;
  }
  return signed.signedUrl;
}

export function useSignedPersonalizationImageUrl(value: string | null | undefined) {
  const { data, isLoading } = useQuery({
    queryKey: ['signed-personalization-image-url', value],
    queryFn: () => signPersonalizationImageUrl(value),
    enabled: !!value,
    staleTime: (SIGNED_URL_TTL_SECONDS - 60) * 1000,
    gcTime: SIGNED_URL_TTL_SECONDS * 1000,
  });

  return { signedUrl: data ?? null, isLoading: !!value && isLoading };
}
