import { toast } from 'sonner';
import { extractMockupStoragePath, signMockupAssetPaths } from '@/lib/mockup-storage';
import { logger } from '@/lib/logger';
import type { MockupDraftData } from '@/hooks/mockup/useMockupDraft';

/** Marca, no logoPreview do localStorage, uma logo data: URL que não cabe ali (quota). */
export const LOGO_PENDING_PREFIX = 'draft-logo-pending:';

/**
 * L131 — `mockup-assets` é privado: o rascunho grava o CAMINHO, e a leitura precisa
 * devolver URL assinada nova (a anterior expira em 7 dias). `data:`/URL externa
 * passam intactos; falha de assinatura mantém o valor original (nunca lança).
 */
export async function refreshMockupLogoPreviews(
  values: Array<string | null | undefined>,
): Promise<Array<string | null | undefined>> {
  const paths = values.map((value) => extractMockupStoragePath(value));
  const signed = await signMockupAssetPaths(paths.filter((path): path is string => !!path));
  return values.map((value, index) => {
    const path = paths[index];
    return (path && signed.get(path)) || value;
  });
}

/**
 * Troca os marcadores de logo pendente do rascunho local pela URL http do backend
 * quando a área de mesmo id guarda o upload da mesma imagem; senão a área fica sem logo.
 */
export function resolvePendingLogos(
  local: MockupDraftData,
  backend: MockupDraftData | null,
): MockupDraftData {
  let lost = false;
  const resolved = {
    ...local,
    personalizationAreas: local.personalizationAreas.map((a) => {
      if (!a.logoPreview?.startsWith(LOGO_PENDING_PREFIX)) return a;
      const fp = a.logoPreview.slice(LOGO_PENDING_PREFIX.length);
      const uploaded = backend?.personalizationAreas.find((ba) => ba.id === a.id)?.logoPreview;
      // L131: o backend guarda o CAMINHO (`…/-<fingerprint>.png`); URL assinada
      // também contém o fingerprint, então o teste do nome serve para os dois.
      const match = uploaded?.includes(`-${fp}.`) ? uploaded : null;
      if (!match) {
        lost = true;
        logger.warn('[useMockupDraft] logo do rascunho local não chegou ao backend', {
          areaId: a.id,
        });
      }
      return { ...a, logoPreview: match };
    }),
  };
  if (lost) {
    toast.warning('A logo deste rascunho não chegou a ser salva. Envie a logo de novo.', {
      id: 'mockup-draft-logo-perdida',
    });
  }
  return resolved;
}
