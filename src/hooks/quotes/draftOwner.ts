/**
 * Dono dos rascunhos de orçamento neste navegador.
 *
 * As chaves de rascunho não levam a pessoa. Quando outra pessoa entra, os rascunhos
 * de quem saiu vão para uma área com o id dela e os de quem entrou voltam ao lugar:
 * ninguém restaura o orçamento de outra conta e nada é apagado.
 */
import { CHAVE_BASE } from '@/hooks/quotes/draftSlots';
import { QUOTE_DRAFT_KEY_PREFIX } from '@/hooks/quotes/quoteDraftApply';
import { logger } from '@/lib/logger';

const CHAVE_DO_DONO = 'quote_builder_draft_user';
const GUARDADO = 'quote_user:';
const PREFIXOS = [`${CHAVE_BASE}:`, 'quote_builder_owner:', QUOTE_DRAFT_KEY_PREFIX] as const;

const ehRascunho = (chave: string) =>
  chave === CHAVE_BASE || PREFIXOS.some((prefixo) => chave.startsWith(prefixo));

function mover(de: string, para: string): void {
  const valor = localStorage.getItem(de);
  if (valor === null) return;
  localStorage.removeItem(de);
  try {
    localStorage.setItem(para, valor);
  } catch (err) {
    localStorage.setItem(de, valor);
    throw err;
  }
}

export function adotarRascunhosDoUsuario(userId: string): void {
  try {
    const anterior = localStorage.getItem(CHAVE_DO_DONO);
    if (anterior === userId) return;
    if (anterior) {
      const meus = `${GUARDADO}${userId}:`;
      Object.keys(localStorage)
        .filter(ehRascunho)
        .forEach((chave) => mover(chave, `${GUARDADO}${anterior}:${chave}`));
      Object.keys(localStorage)
        .filter((chave) => chave.startsWith(meus))
        .forEach((chave) => mover(chave, chave.slice(meus.length)));
    }
    localStorage.setItem(CHAVE_DO_DONO, userId);
  } catch (err) {
    logger.warn('[AutoSave] Não foi possível separar os rascunhos por pessoa', err);
  }
}
