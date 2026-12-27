import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface StorageLocation {
  bucket: string;
  path: string;
}

/**
 * Extrai bucket e caminho de uma URL do Supabase Storage.
 *
 * O `secure-upload` devolve `getPublicUrl(...)`, que aponta para
 * `/object/public/<bucket>/<path>` — mas `personalization-images` é um bucket
 * privado, e essa URL responde 400. Para exibir o arquivo é preciso assinar.
 *
 * Devolve `null` para qualquer coisa que não seja uma URL do Storage
 * (data:, blob:, http externo), para o chamador seguir com a URL original.
 */
export function parseStorageUrl(url: string | null | undefined): StorageLocation | null {
  if (!url) return null;
  const marker = '/storage/v1/object/';
  const at = url.indexOf(marker);
  if (at === -1) return null;

  const rest = url.slice(at + marker.length);
  const withoutQuery = rest.split('?')[0].split('#')[0];
  const slash = withoutQuery.indexOf('/');
  if (slash === -1) return null;

  const kind = withoutQuery.slice(0, slash);
  if (kind !== 'public' && kind !== 'sign' && kind !== 'authenticated') return null;

  const afterKind = withoutQuery.slice(slash + 1);
  const bucketEnd = afterKind.indexOf('/');
  if (bucketEnd === -1) return null;

  const bucket = afterKind.slice(0, bucketEnd);
  const path = decodeURIComponent(afterKind.slice(bucketEnd + 1));
  if (!bucket || !path) return null;
  return { bucket, path };
}

const TTL_SECONDS = 60 * 60 * 6;
// Evita assinar o mesmo caminho a cada render/preview: o cache vale por sessão.
const cache = new Map<string, { url: string; expiresAt: number }>();
const inFlight = new Map<string, Promise<string | null>>();

async function signOnce(location: StorageLocation): Promise<string | null> {
  const key = `${location.bucket}/${location.path}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.url;

  const running = inFlight.get(key);
  if (running) return running;

  const promise = (async () => {
    try {
      const { data, error } = await supabase.storage
        .from(location.bucket)
        .createSignedUrl(location.path, TTL_SECONDS);
      if (error || !data?.signedUrl) {
        logger.warn('[storage] createSignedUrl failed:', key, error?.message);
        return null;
      }
      cache.set(key, {
        url: data.signedUrl,
        expiresAt: Date.now() + (TTL_SECONDS - 60) * 1000,
      });
      return data.signedUrl;
    } catch (err) {
      logger.warn('[storage] createSignedUrl threw:', key, err);
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}

/** Limpa o cache — usado quando um arquivo é substituído no mesmo caminho. */
export function invalidateSignedUrl(bucket: string, path: string) {
  cache.delete(`${bucket}/${path}`);
}

/** Versão assinada de uma URL do Storage; devolve a própria URL se não der para assinar. */
export async function resolveStorageUrl(url: string): Promise<string> {
  const location = parseStorageUrl(url);
  if (!location) return url;
  return (await signOnce(location)) ?? url;
}

/**
 * Como `useStorageImageUrl`, mas devolve `null` enquanto assina — para player de
 * vídeo, que daria erro se recebesse primeiro a URL que o bucket privado recusa.
 */
export function useSignedStorageUrl(url: string | null | undefined): string | null {
  const [signed, setSigned] = useState<{ source: string; url: string } | null>(null);
  const needsSignature = parseStorageUrl(url) !== null;

  useEffect(() => {
    let active = true;
    if (!url || !parseStorageUrl(url)) return;
    resolveStorageUrl(url).then((resolved) => {
      if (active) setSigned({ source: url, url: resolved });
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!needsSignature) return url ?? null;
  return signed && signed.source === url ? signed.url : null;
}

/**
 * URL que realmente carrega o arquivo.
 *
 * Enquanto a assinatura não chega, devolve a URL original (comportamento
 * anterior). Se a assinatura falhar, continua na original — nunca fica pior.
 */
export function useStorageImageUrl(url: string | null | undefined): string | null {
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setResolved(null);
    const location = parseStorageUrl(url);
    if (!location) return;

    void signOnce(location).then((signed) => {
      if (!active || !signed) return;
      setResolved(signed);
    });

    return () => {
      active = false;
    };
  }, [url]);

  return resolved ?? url ?? null;
}
