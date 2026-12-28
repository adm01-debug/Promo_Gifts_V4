/** Capa do cartão de um kit salvo: a primeira imagem da caixa ou dos itens. */
import type { CustomKitRow } from '@/hooks/kit-builder/useCustomKitPersistence';

function snapshotImageUrl(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row: Record<string, unknown> = { ...value };
  for (const key of ['imageUrl', 'primary_image_url', 'image_url']) {
    const candidate = row[key];
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  if (Array.isArray(row.images)) {
    const image = row.images.find(
      (candidate): candidate is string =>
        typeof candidate === 'string' && candidate.trim().length > 0,
    );
    if (image) return image;
  }
  return null;
}

export function customKitCoverImage(kit: CustomKitRow): string | null {
  return (
    snapshotImageUrl(kit.box_data) || kit.items_data.map(snapshotImageUrl).find(Boolean) || null
  );
}
