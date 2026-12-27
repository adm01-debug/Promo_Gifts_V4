import { useEffect, useRef, useCallback } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { logger } from '@/lib/logger';
import {
  CHAVE_BASE,
  descartarRascunhoDaAba,
  escolherRascunho,
  marcarRascunhoGravado,
  outrosRascunhos,
  rascunhoParaGravar,
  rascunhoParaRecuperar,
} from '@/hooks/quotes/draftSlots';

// Versao atual do schema do payload de AutoSave
const AUTOSAVE_SCHEMA_VERSION = 2;

interface AutoSavePayload<T> {
  version: number;
  data: T;
  savedAt: string;
}

interface AutoSaveOptions<T> {
  enabled: boolean;
  restoreEnabled?: boolean;
  data: T;
  onRestore?: (data: T) => void;
  debounceMs?: number;
  key?: string;
  /**
   * GUARD: valida o rascunho lido do localStorage ANTES de entregar a `onRestore`.
   * Sem isto, um envelope corrompido ou adulterado (`quantity: 'bad'`, item sem
   * `product_id`) ia direto para o estado do construtor e virava preço NaN na tela
   * do vendedor. `false` descarta a restauração sem apagar o storage — o rascunho é
   * a única cópia do trabalho dele e fica para investigação.
   */
  validate?: (data: unknown) => boolean;
}

/**
 * Migra dados de versoes antigas para a versao atual.
 */
export function migratePayload<T>(
  payload: unknown,
  currentVersion: number = AUTOSAVE_SCHEMA_VERSION,
): AutoSavePayload<T> | null {
  if (!payload || typeof payload !== 'object') return null;

  const versioned = payload as { version?: number };

  if (!versioned.version) {
    logger.debug('[AutoSave] Migrating from v1 to v2');
    return {
      version: currentVersion,
      data: payload as T,
      savedAt: new Date().toISOString(),
    };
  }

  if (versioned.version > currentVersion) {
    logger.warn(
      '[AutoSave] Future payload version detected, skipping restore to prevent state corruption',
    );
    return null;
  }

  return payload as AutoSavePayload<T>;
}

const STALE_DRAFT_DAYS = 7;

/**
 * FIX-E03/E11: Remove stale quote_draft_* and quote_builder_autosave entries from
 * localStorage to free space. Called before retrying after a QuotaExceededError
 * and also runs once on hook mount to prevent accumulation of old 'new' quote drafts.
 */
export function cleanOldQuoteDrafts(olderThanDays = STALE_DRAFT_DAYS): number {
  const cutoff = Date.now() - olderThanDays * 86_400_000;
  let removed = 0;
  const keys = Object.keys(localStorage);
  for (const k of keys) {
    if (!k.startsWith('quote_draft_') && k !== CHAVE_BASE && !k.startsWith(`${CHAVE_BASE}:`))
      continue;
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { savedAt?: string };
      const savedAt = parsed.savedAt ? new Date(parsed.savedAt).getTime() : 0;
      if (savedAt < cutoff) {
        localStorage.removeItem(k);
        removed++;
      }
    } catch {
      localStorage.removeItem(k);
      removed++;
    }
  }
  return removed;
}

/**
 * Libera espaço sem perder orçamento: remove só o histórico de versões (`…_v<timestamp>`),
 * que é cópia. O rascunho atual de cada orçamento fica.
 */
export function freeDraftHistory(currentKey: string): number {
  const history = Object.keys(localStorage).filter(
    (k) => k !== currentKey && k.startsWith('quote_draft_') && /_v\d+$/.test(k),
  );
  history.forEach((k) => localStorage.removeItem(k));
  return history.length + cleanOldQuoteDrafts();
}

function avisarOutrosRascunhos(chaveAtual: string | null): void {
  const outros = outrosRascunhos(chaveAtual);
  const [recente] = outros;
  if (!recente) return;
  const quando = recente.salvoEm ? ` de ${format(recente.salvoEm, "dd/MM 'às' HH:mm")}` : '';
  toast.warning(
    outros.length === 1
      ? 'Há outro rascunho de orçamento neste navegador'
      : `Há ${outros.length} outros rascunhos de orçamento neste navegador`,
    {
      description: `O mais recente${quando} tem ${recente.itens} item(ns). Nada foi apagado.`,
      duration: 10000,
      action: {
        label: 'Abrir',
        onClick: () => {
          escolherRascunho(recente.chave);
          window.location.reload();
        },
      },
    },
  );
}

/**
 * Hook para persistencia automatica de rascunhos no LocalStorage com versionamento.
 */
export function useAutoSaveQuote<T>({
  enabled,
  restoreEnabled = enabled,
  data,
  onRestore,
  debounceMs = 2000,
  key = CHAVE_BASE,
  validate,
}: AutoSaveOptions<T>) {
  const lastSavedRef = useRef<string>('');
  const hasRestoredRef = useRef(false);

  /**
   * BUG-07 FIX: capturar onRestore em ref para estabilizar as deps do useEffect.
   */
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;
  const validateRef = useRef(validate);
  validateRef.current = validate;

  // Efeito de carregamento inicial (Restaurar)
  useEffect(() => {
    if (!restoreEnabled || hasRestoredRef.current) return;
    hasRestoredRef.current = true;

    const porAba = key === CHAVE_BASE;
    const chave = porAba ? rascunhoParaRecuperar() : key;
    if (porAba) avisarOutrosRascunhos(chave);

    const saved = chave ? localStorage.getItem(chave) : null;
    if (chave && saved) {
      try {
        const payload = JSON.parse(saved);
        const migrated = migratePayload<T>(payload);

        if (migrated && migrated.data && onRestoreRef.current) {
          // GUARD: rascunho so entra no estado depois de validado (ver `validate`).
          if (validateRef.current && !validateRef.current(migrated.data)) {
            logger.warn('[AutoSave] Rascunho recusado pela validacao; estado nao foi alterado');
            toast.warning('Rascunho anterior nao pode ser restaurado (conteudo invalido).', {
              description:
                'O formulario foi iniciado em branco. O rascunho foi mantido para investigacao.',
              duration: 6000,
            });
            return;
          }
          onRestoreRef.current(migrated.data);
          lastSavedRef.current = JSON.stringify(migrated.data);
        }
      } catch (e) {
        // BUG-AUTOSAVE-CORRUPT FIX: previously silent — user had no idea the draft
        // was lost. Now we notify and purge the corrupted entry so it isn't retried.
        logger.error('Failed to parse/migrate autosave data', e);
        try {
          localStorage.removeItem(chave);
        } catch {
          /* ignore */
        }
        toast.warning('Rascunho anterior não pôde ser restaurado (dados corrompidos).', {
          description: 'O formulário foi iniciado em branco. Salve o orçamento assim que possível.',
          duration: 6000,
        });
      }
    }
  }, [restoreEnabled, key]);

  // FIX-E11: Clean up stale drafts once per hook instance to prevent accumulation.
  useEffect(() => {
    if (!enabled) return;
    const removed = cleanOldQuoteDrafts();
    if (removed > 0) logger.debug(`[AutoSave] Cleaned ${removed} stale draft(s) from localStorage`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally run once per mount

  // Efeito de salvamento (Debounced)
  // NOTE: `data` MUST stay in deps. Each `data` change cancels the pending timer
  // and starts a fresh one — that is the intended debounce behaviour.
  // Moving `data` to a ref (like onRestoreRef above) would break debouncing:
  // the timer would no longer reset on rapid changes, and could fire with stale state.
  useEffect(() => {
    if (!enabled) return;

    const timer = setTimeout(() => {
      const stringData = JSON.stringify(data);

      if (stringData === lastSavedRef.current) return;

      const payload: AutoSavePayload<T> = {
        version: AUTOSAVE_SCHEMA_VERSION,
        data,
        savedAt: new Date().toISOString(),
      };

      const serialized = JSON.stringify(payload);

      const porAba = key === CHAVE_BASE;
      const chave = porAba ? rascunhoParaGravar() : key;
      if (!chave) return;

      // FIX-E03: Handle QuotaExceededError — clean stale drafts then retry once.
      try {
        localStorage.setItem(chave, serialized);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'QuotaExceededError') {
          const removed = freeDraftHistory(chave);
          logger.warn(`[AutoSave] Quota exceeded — cleaned ${removed} draft(s), retrying`);
          try {
            localStorage.setItem(chave, serialized);
          } catch (retryErr) {
            logger.error(
              '[AutoSave] Quota exceeded even after cleanup — draft NOT saved',
              retryErr,
            );
            return;
          }
        } else {
          logger.error('[AutoSave] Unexpected error saving draft', err);
          return;
        }
      }

      if (porAba) marcarRascunhoGravado(chave);
      lastSavedRef.current = stringData;
      logger.debug(`[AutoSave] Quote saved to localStorage (v${AUTOSAVE_SCHEMA_VERSION})`);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [data, enabled, key, debounceMs]);

  /**
   * BUG-13 FIX: clearAutoSave agora memoizado com useCallback.
   *
   * PROBLEMA ORIGINAL: clearAutoSave era uma funcao inline sem useCallback.
   * Callers que a usavam em deps de useEffect recebiam nova referencia a cada render.
   */
  const clearAutoSave = useCallback(() => {
    if (key === CHAVE_BASE) descartarRascunhoDaAba();
    else localStorage.removeItem(key);
    lastSavedRef.current = '';
  }, [key]);

  return { clearAutoSave };
}
