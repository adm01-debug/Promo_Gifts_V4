/**
 * Caminhos e URL assinada dos buckets privados `mockup-assets` e `avatars`.
 *
 * Os dois buckets ficaram `public = true` por muito tempo, então todo objeto era
 * legível por qualquer pessoa que tivesse a URL. Desde a migration
 * 20261206080000 os buckets são privados: o banco guarda o CAMINHO e a URL é
 * assinada na hora da leitura. As colunas antigas de URL continuam sendo lidas
 * como fallback para registros que nunca foram migrados.
 */
import { supabase } from '@/integrations/supabase/client';

export const MOCKUP_ASSETS_BUCKET = 'mockup-assets';
export const AVATARS_BUCKET = 'avatars';

/** 1 hora. Suficiente para a sessão de leitura e curto o bastante para a URL não vazar. */
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 60 * 60;

/** Extrai o caminho de uma URL pública antiga (`.../object/public/<bucket>/<path>`). */
export function storagePathFromPublicUrl(url: string | null | undefined, bucket: string): string | null {
  if (!url) return null;
  const marker = `/object/public/${bucket}/`;
  const index = url.indexOf(marker);
  if (index < 0) return null;
  const path = url.slice(index + marker.length).split('?')[0];
  return path || null;
}

export interface StorageAssetRef {
  /** Caminho dentro do bucket — formato preferido. */
  path?: string | null;
  /** URL legada, usada só quando não há caminho. */
  url?: string | null;
}

function resolvePath(ref: StorageAssetRef, bucket: string): string | null {
  if (ref.path) return ref.path;
  return storagePathFromPublicUrl(ref.url, bucket);
}

/**
 * Devolve uma URL assinada para o objeto. Se o registro só tiver a URL legada
 * (nada migrado), devolve a própria URL para não haver regressão visual no dia
 * em que o bucket for fechado.
 */
export async function resolveStorageAssetUrl(
  ref: StorageAssetRef | null | undefined,
  bucket: string,
  ttlSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS,
): Promise<string | null> {
  if (!ref) return null;
  const path = resolvePath(ref, bucket);
  if (!path) return ref.url ?? null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, ttlSeconds);
  if (error || !data?.signedUrl) return ref.url ?? null;
  return data.signedUrl;
}

/** Versão em lote: uma chamada ao storage para todos os objetos de mesmo bucket. */
export async function resolveStorageAssetUrls(
  refs: Array<StorageAssetRef | null | undefined>,
  bucket: string,
  ttlSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS,
): Promise<Array<string | null>> {
  const paths = refs.map((ref) => (ref ? resolvePath(ref, bucket) : null));
  const toSign = [...new Set(paths.filter((p): p is string => !!p))];
  const signed = new Map<string, string>();
  if (toSign.length > 0) {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(toSign, ttlSeconds);
    if (!error) {
      for (const row of data ?? []) {
        if (row.path && row.signedUrl) signed.set(row.path, row.signedUrl);
      }
    }
  }
  return refs.map((ref, i) => {
    const path = paths[i];
    if (path && signed.has(path)) return signed.get(path) ?? null;
    return ref?.url ?? null;
  });
}