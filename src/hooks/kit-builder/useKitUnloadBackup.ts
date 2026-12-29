/**
 * Cópia local do rascunho gravada no `beforeunload`, para recuperar o que não
 * chegou ao banco quando a aba fecha.
 */
import { useCallback, useEffect, useRef } from 'react';
import type {
  KitAISuggestionBrief,
  KitBox,
  KitIdentity,
  KitItem,
  KitPersonalization,
  KitType,
} from '@/lib/kit-builder';
import type { buildKitPersistencePayload, KitDraftClient } from '@/lib/kit-builder/persistence';

const LS_BACKUP_KEY_PREFIX = 'kit-builder-unload-backup';

/** Gravação enviada e ainda sem resposta: reenviar igual não duplica. */
export interface PendingKitOperation {
  requestId: string;
  kitId?: string;
  expectedRevision: number | null;
  payload: ReturnType<typeof buildKitPersistencePayload>;
  /** Versao das edicoes que esta operacao carrega, para nao regravar a mesma edicao. */
  editVersion?: number;
}

export interface BackupFullState {
  name: string;
  kitType: KitType;
  box: KitBox | null;
  items: KitItem[];
  personalization: KitPersonalization;
  identity?: KitIdentity;
  notes?: string;
  qty: number;
  quantityUnconfirmed?: boolean;
  quoteClient?: KitDraftClient;
  aiBriefing?: KitAISuggestionBrief;
  pendingOperation?: PendingKitOperation;
}

export interface UnloadBackup {
  kitId: string | null;
  snapshot: string;
  savedAt: number;
  revision?: number | null;
  fullState?: BackupFullState;
}

export function useKitUnloadBackup(
  userId: string | undefined,
  enabled: boolean,
  /** `null` quando não há nada por gravar. */
  read: () => UnloadBackup | null,
) {
  const readRef = useRef(read);
  readRef.current = read;
  // Set to true by persistUnloadBackup immediately before cross-kit navigation
  // so the beforeunload handler won't overwrite the just-persisted backup.
  const suppressNextRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const handleBeforeUnload = () => {
      const backup = userId ? readRef.current() : null;
      if (!backup) return;
      if (suppressNextRef.current) {
        suppressNextRef.current = false;
        return;
      }
      try {
        localStorage.setItem(`${LS_BACKUP_KEY_PREFIX}-${userId}`, JSON.stringify(backup));
      } catch {
        // localStorage may be unavailable in private browsing — fail silently.
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [enabled, userId]);

  const consumeUnloadBackup = useCallback((): UnloadBackup | null => {
    if (!userId) return null;
    try {
      const key = `${LS_BACKUP_KEY_PREFIX}-${userId}`;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      localStorage.removeItem(key);
      const backup: UnloadBackup = JSON.parse(raw);
      return backup;
    } catch {
      return null;
    }
  }, [userId]);

  const persistUnloadBackup = useCallback(
    (backup: UnloadBackup) => {
      if (!userId) return;
      try {
        suppressNextRef.current = true;
        localStorage.setItem(`${LS_BACKUP_KEY_PREFIX}-${userId}`, JSON.stringify(backup));
      } catch {
        // localStorage indisponível — falha silenciosa
      }
    },
    [userId],
  );

  return { consumeUnloadBackup, persistUnloadBackup };
}
