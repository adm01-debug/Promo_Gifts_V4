/**
 * Mockups anexados ao item do orçamento (`quote_items.mockup_urls`) na proposta.
 *
 * O item guarda o caminho no bucket privado: o endereço é assinado só na hora de
 * montar o documento, e o PDF leva a imagem embutida (nenhum link vai junto).
 * Anexo que não abre fica de fora; a proposta sai do mesmo jeito.
 */
import type { ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';
import { logger } from '@/lib/logger';
import { extractMockupStoragePath, MOCKUP_ASSETS_BUCKET } from '@/lib/mockup-storage';

const SIGNED_URL_TTL_SECONDS = 10 * 60;
const FETCH_TIMEOUT_MS = 10_000;

/** Endereço de curta duração do anexo; `null` quando não dá para abrir. */
export async function signProposalMockup(value: string): Promise<string | null> {
  if (value.startsWith('data:image/')) return value;
  const path = extractMockupStoragePath(value);
  if (!path) return null;
  // Import tardio: o client do Supabase registra o evento `init` no logger ao ser
  // carregado, e quem importa este módulo (componentes do PDF) não deve disparar
  // essa inicialização só por existir.
  const { supabase } = await import('@/integrations/supabase/client');
  try {
    const { data, error } = await supabase.storage
      .from(MOCKUP_ASSETS_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) {
      logger.warn('[proposalMockups] Falha ao assinar o mockup anexado', { error });
      return null;
    }
    return data.signedUrl;
  } catch (error) {
    logger.warn('[proposalMockups] Falha ao assinar o mockup anexado', { error });
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler a imagem'));
    reader.readAsDataURL(blob);
  });
}

async function embedProposalMockup(value: string): Promise<string | null> {
  const url = await signProposalMockup(value);
  if (!url || url.startsWith('data:')) return url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const blob = await response.blob();
    return blob.type.startsWith('image/') ? await blobToDataUrl(blob) : null;
  } catch (error) {
    logger.warn('[proposalMockups] Falha ao abrir o mockup anexado', { error });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Embute os mockups para o PDF. `failed` conta os anexos que ficaram de fora. */
export async function embedProposalMockups(
  data: ProposalTemplateData,
): Promise<{ data: ProposalTemplateData; failed: number }> {
  if (!data.items.some((item) => item.mockupPaths?.length)) return { data, failed: 0 };
  let failed = 0;
  const items = await Promise.all(
    data.items.map(async (item) => {
      if (!item.mockupPaths?.length) return item;
      const images = await Promise.all(Array.from(new Set(item.mockupPaths), embedProposalMockup));
      const mockupImages = images.filter((image): image is string => image !== null);
      failed += images.length - mockupImages.length;
      return { ...item, mockupImages };
    }),
  );
  return { data: { ...data, items }, failed };
}
