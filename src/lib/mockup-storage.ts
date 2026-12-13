/**
 * Mockup Storage Utilities
 *
 * Handles uploading logos and mockup assets to the storage bucket
 * instead of storing base64 in the database.
 *
 * Balde privado (L131): `mockup-assets` não é público. Toda leitura passa por URL
 * assinada — `extractMockupStoragePath` aceita URL legada pública e caminho, e
 * `resolveMockupAssetUrl` devolve URL assinada. O banco guarda o CAMINHO
 * (`{uid}/logos/…`, `{uid}/mockup-layouts/…`), nunca a URL assinada, que expira.
 */

import { supabase } from '@/integrations/supabase/client';

import { logger } from '@/lib/logger';
/** P0 #5: bucket mockup-assets privado — a URL assinada cobre o uso imediato;
 * a exibição posterior sempre re-assina a partir do caminho (extractMockupStoragePath). */
const LOGO_SIGNED_URL_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Upload a base64 image to the mockup-assets bucket.
 * Returns a signed URL (7 days) of the uploaded file.

/** Bucket dos logos, layouts e mockups do módulo. */
export const MOCKUP_ASSETS_BUCKET = 'mockup-assets';

/**
 * TTL das URLs assinadas exibidas/compartilhadas. 7 dias — mesmo valor do PDF do
 * orçamento (`QUOTE_PDF_SIGNED_URL_TTL_SECONDS`): abre no e-mail/WhatsApp/Bitrix de
 * quem recebeu, e é reemitida a cada leitura.
 */
export const MOCKUP_ASSET_SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7;

const MOCKUP_ASSET_URL_RE = /\/storage\/v1\/object\/(?:public|sign)\/mockup-assets\/(.+)$/;

/** Prefixos de valor que já são uma URL utilizável (não são caminho do bucket). */
function isAbsoluteAssetValue(value: string): boolean {
  return /^(?:https?:|data:|blob:)/i.test(value);
}

/**
 * Caminho no bucket `mockup-assets` a partir de URL pública/assinada ou do próprio
 * caminho. Devolve `null` para URL externa, `data:` e valores vazios.
 */
export function extractMockupStoragePath(value?: string | null): string | null {
  if (!value) return null;
  const clean = value.split('?')[0] ?? '';
  if (!clean) return null;
  const match = MOCKUP_ASSET_URL_RE.exec(clean);
  if (match?.[1]) return match[1];
  // Já é caminho (backfill grava caminho): `{uid}/logos/…`.
  if (!isAbsoluteAssetValue(clean) && clean.includes('/')) return clean;
  return null;
}

/**
 * Assina em lote os caminhos do bucket. Best-effort: caminho que falha fica de fora
 * do mapa e o chamador cai para o valor original (degradação de exibição, nunca erro).
 */
export async function signMockupAssetPaths(
  paths: string[],
  ttlSeconds: number = MOCKUP_ASSET_SIGNED_URL_TTL_SECONDS,
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  const signed = new Map<string, string>();
  if (unique.length === 0) return signed;

  const { data, error } = await supabase.storage
    .from(MOCKUP_ASSETS_BUCKET)
    .createSignedUrls(unique, ttlSeconds);

  if (error) {
    logger.warn('[mockup-storage] Falha ao assinar assets do mockup', { error });
    return signed;
  }

  for (const item of data ?? []) {
    if (item.error || !item.signedUrl || !item.path) continue;
    signed.set(item.path, item.signedUrl);
  }
  return signed;
}

/**
 * Resolve um valor guardado (caminho ou URL legada pública) em URL utilizável.
 * URL externa/`data:` volta como está; falha de assinatura volta o valor original.
 */
export async function resolveMockupAssetUrl(
  value?: string | null,
  ttlSeconds?: number,
): Promise<string | null> {
  if (!value) return null;
  const path = extractMockupStoragePath(value);
  if (!path) return value;
  const signed = await signMockupAssetPaths([path], ttlSeconds);
  return signed.get(path) ?? value;
}

/**
 * Upload a base64 image to the mockup-assets bucket.
 * Returns a signed URL of the uploaded file — persist `extractMockupStoragePath(url)`,
 * not the URL, because the signature expires.
 */
export async function uploadLogoToStorage(
  userId: string,
  base64Data: string,
  fileName?: string,
): Promise<string | null> {
  try {
    // Convert base64 to blob
    const base64Content = base64Data.split(',')[1];
    if (!base64Content) return null;

    const mimeMatch = /data:([^;]+);/.exec(base64Data);
    const mimeType = mimeMatch?.[1] || 'image/png';
    const extension = mimeType.split('/')[1] || 'png';

    // BUG-09 FIX: Uint8Array.from with a mapping callback is ~10× faster than a manual
    // for-loop iterating char by char over strings that can reach ~2.7 MB (2 MB logo → base64).
    const byteArray = Uint8Array.from(atob(base64Content), (c) => c.charCodeAt(0));
    const blob = new Blob([byteArray], { type: mimeType });

    // Generate unique file path: userId/logos/timestamp-name.ext
    const safeName = (fileName || 'logo').replace(/[^a-zA-Z0-9-_]/g, '_');
    const filePath = `${userId}/logos/${Date.now()}-${safeName}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('mockup-assets')
      .upload(filePath, blob, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadError) {
      logger.error('[mockup-storage] Upload error:', uploadError);
      return null;
    }

    const { data: urlData, error: signError } = await supabase.storage
      .from('mockup-assets')
      .createSignedUrl(filePath, LOGO_SIGNED_URL_TTL_SECONDS);

    if (signError || !urlData?.signedUrl) {
      logger.error('[mockup-storage] Sign URL error:', signError);
      return null;
    }

    return urlData.signedUrl;
    const { data: signed, error: signError } = await supabase.storage
      .from(MOCKUP_ASSETS_BUCKET)
      .createSignedUrl(filePath, MOCKUP_ASSET_SIGNED_URL_TTL_SECONDS);

    if (signError || !signed?.signedUrl) {
      logger.error('[mockup-storage] Signed URL error:', signError);
      return null;
    }

    return signed.signedUrl;
  } catch (err) {
    logger.error('[mockup-storage] Exception during upload:', err);
    return null;
  }
}

/**
 * Download an image from a URL as a blob and trigger browser download.
 * Works for cross-origin URLs by fetching the image first.
 */
export async function downloadImageFromUrl(url: string, fileName: string): Promise<void> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    // BUG-07 FIX: without this check a 404/CORS error body was silently turned into a corrupt
    // blob, which then downloaded as a broken file with no user-visible error.
    if (!response.ok) {
      throw new Error(`Falha ao baixar imagem (${response.status})`);
    }
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Cleanup blob URL after short delay
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  } catch (err) {
    logger.error('[mockup-storage] Download error:', err);
    // Fallback: open in new tab
    window.open(url, '_blank');
  }
}

/**
 * Download an image URL wrapped inside a single-page PDF.
 */
export async function downloadImageAsPdfFromUrl(url: string, fileName: string): Promise<void> {
  try {
    const [{ jsPDF }, response] = await Promise.all([
      import('jspdf'),
      fetch(url, { cache: 'no-store' }),
    ]);

    if (!response.ok) {
      throw new Error(`Falha ao baixar imagem (${response.status})`);
    }

    const blob = await response.blob();
    const dataUrl = await blobToDataUrl(blob);
    const imageInfo = await getImageInfo(dataUrl);

    const orientation = imageInfo.width > imageInfo.height ? 'landscape' : 'portrait';
    const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const imageRatio = imageInfo.width / imageInfo.height;
    const pageRatio = pageWidth / pageHeight;

    let renderWidth = pageWidth;
    let renderHeight = pageHeight;
    let offsetX = 0;
    let offsetY = 0;

    if (imageRatio > pageRatio) {
      renderHeight = pageWidth / imageRatio;
      offsetY = (pageHeight - renderHeight) / 2;
    } else {
      renderWidth = pageHeight * imageRatio;
      offsetX = (pageWidth - renderWidth) / 2;
    }

    const imageFormat = blob.type.includes('png') ? 'PNG' : 'JPEG';
    pdf.addImage(
      dataUrl,
      imageFormat,
      offsetX,
      offsetY,
      renderWidth,
      renderHeight,
      undefined,
      'FAST',
    );

    const pdfFileName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    pdf.save(pdfFileName);
  } catch (err) {
    logger.error('[mockup-storage] PDF download error:', err);
    window.open(url, '_blank');
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Falha ao converter blob para data URL'));
    reader.readAsDataURL(blob);
  });
}

function getImageInfo(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Falha ao carregar imagem para PDF'));
    img.src = src;
  });
}
