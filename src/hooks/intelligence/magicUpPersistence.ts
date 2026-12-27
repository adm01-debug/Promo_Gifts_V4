/**
 * O que o Magic Up grava e lê de `magic_up_generations`: a imagem vai para o bucket
 * privado `mockup-assets` (o banco guarda o caminho) e é assinada na leitura.
 * Linhas antigas com `data:` continuam como estão.
 */
import {
  extractMockupStoragePath,
  signMockupAssetPaths,
  uploadLogoToStorage,
} from '@/lib/mockup-storage';
import type { Json } from '@/integrations/supabase/types';

export const toJson = (value: unknown): Json => JSON.parse(JSON.stringify(value ?? null));

export const toJsonRecord = (value: Json | null | undefined): Record<string, Json | undefined> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

/** `saved` vai para o banco; `url` vai para a tela. */
export async function storeMagicUpImage(
  userId: string | undefined,
  imageUrl: string,
): Promise<{ saved: string; url: string }> {
  const original = { saved: imageUrl, url: imageUrl };
  if (!userId || !imageUrl.startsWith('data:')) return original;
  const url = await uploadLogoToStorage(userId, imageUrl, 'criativo', 'magic-up');
  const saved = extractMockupStoragePath(url);
  // Sem envio, grava o `data:` como antes: a imagem já foi paga e não pode se perder.
  return url && saved ? { saved, url } : original;
}

export async function signMagicUpImages<T extends { generated_image_url: string }>(
  rows: T[],
): Promise<T[]> {
  const paths = rows.map((row) => extractMockupStoragePath(row.generated_image_url) ?? '');
  const signed = await signMockupAssetPaths(paths);
  return rows.map((row, index) => {
    const url = signed.get(paths[index] ?? '');
    return url ? { ...row, generated_image_url: url } : row;
  });
}
