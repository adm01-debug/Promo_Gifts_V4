import type {
  Magazine,
  MagazineClientBranding,
  MagazineContentSettings,
  MagazinePageOrder,
  MagazineProductSnapshot,
  MagazineTemplateId,
} from '@/types/magazine';
import { logger } from '@/lib/logger';
import { newRequestId, REQUEST_ID_HEADER } from '@/lib/telemetry/requestId';

export interface PublicViewPayload {
  id: string;
  title: string;
  subtitle: string | null;
  templateId: MagazineTemplateId;
  branding: MagazineClientBranding;
  content: MagazineContentSettings;
  pageOrder: MagazinePageOrder;
  status: Magazine['status'];
  items: Array<{
    id: string;
    productId: string;
    productSnapshot: MagazineProductSnapshot;
    variantColorName: string | null;
    position: number;
    pageNumber: number | null;
    overrides: Partial<MagazineContentSettings>;
  }>;
}

export async function callPublicView(
  token: string,
): Promise<PublicViewPayload | 'unavailable' | null> {
  const base = import.meta.env.VITE_SUPABASE_URL ?? '';
  const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
  if (!base) return 'unavailable';
  try {
    const url = `${base}/functions/v1/magazine-public-view?token=${encodeURIComponent(token)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        [REQUEST_ID_HEADER]: newRequestId(),
        ...(anonKey ? { apikey: anonKey } : {}),
      },
    });
    if (!res.ok) {
      await res.text().catch(() => '');
      // 429/5xx = falha momentânea; os demais 4xx = link inválido, expirado ou despublicado.
      return res.status === 429 || res.status >= 500 ? 'unavailable' : null;
    }
    const payload: PublicViewPayload = await res.json();
    return payload;
  } catch (err) {
    logger.warn('[magazineService] callPublicView failed:', err);
    return 'unavailable';
  }
}
