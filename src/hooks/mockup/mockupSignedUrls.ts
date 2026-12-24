import { supabase } from '@/integrations/supabase/client';
import { extractMockupStoragePath } from '@/hooks/mockup/useClientMockups';
import { logger } from '@/lib/logger';

// P0 #5: bucket mockup-assets privado — mockup_url/layout_url/logo_url guardados no
// banco podem ser URL pública legada (bucket era público) ou já assinada (expira).
// Em ambos os casos o caminho é extraível; HISTORY_URL_TTL_SECONDS re-assina na
// leitura, então nunca depende do que foi persistido continuar válido.
const HISTORY_URL_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Resolve um valor de `mockup_url`/`layout_url`/`logo_url` para uma URL assinada e
 * fresca. Sem caminho extraível (arquivo externo) ou falha ao assinar, devolve o
 * valor original — degradação best-effort, nunca motivo para quebrar a listagem. */
export async function resolveMockupFieldUrl(
  value: string | null | undefined,
): Promise<string | null> {
  if (!value) return null;
  const path = extractMockupStoragePath(value);
  if (!path) return value;
  const { data, error } = await supabase.storage
    .from('mockup-assets')
    .createSignedUrl(path, HISTORY_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    logger.warn('[mockupGenerationService] Falha ao assinar URL do histórico', { path, error });
    return value;
  }
  return data.signedUrl;
}
