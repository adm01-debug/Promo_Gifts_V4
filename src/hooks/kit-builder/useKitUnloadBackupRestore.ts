/**
 * Recupera as edições que ficaram só neste navegador ao fechar a aba
 * (backup gravado no `beforeunload`). Roda uma vez por montagem, depois da
 * hidratação, para não disputar com o carregamento do kit salvo.
 */
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { useKitBuilderPageState } from '@/hooks/kit-builder/useKitBuilderPageState';

type PageState = ReturnType<typeof useKitBuilderPageState>;

export function useKitUnloadBackupRestore(
  state: PageState['state'],
  actions: PageState['actions'],
) {
  const checkedBackupRef = useRef(false);
  useEffect(() => {
    if (state.isHydrating || state.templateId) return;
    if (checkedBackupRef.current) return;
    checkedBackupRef.current = true;

    const backup = actions.consumeUnloadBackup();
    if (!backup) return;

    const ageMs = Date.now() - backup.savedAt;
    // Ignore backups older than 5 minutes — session likely ended intentionally.
    if (ageMs > 300_000) return;

    if (backup.fullState) {
      // Case 1: same kit (or brand-new unsaved kit) — auto-restore silently.
      const sameKit =
        (!backup.kitId && !state.currentKitId) ||
        backup.kitId === state.currentKitId ||
        backup.kitId === state.autoSavedKitId;

      // Guard: if the server already has a newer version saved by another device,
      // don't silently overwrite — offer an explicit choice instead.
      const serverHasNewerVersion =
        typeof backup.revision === 'number' &&
        typeof state.currentRevision === 'number' &&
        backup.revision < state.currentRevision;

      if (sameKit && serverHasNewerVersion) {
        toast.warning('Kit atualizado em outro dispositivo', {
          description:
            'Suas edições partem de uma versão anterior. Deseja restaurá-las mesmo assim?',
          action: {
            label: 'Restaurar mesmo assim',
            onClick: () => {
              actions.restoreFromBackup(backup.fullState!);
              toast.dismiss();
            },
          },
          duration: 10_000,
        });
        return;
      }

      if (sameKit) {
        // If on landing, transition to editor first so the restored content
        // is immediately visible. startFlow must run before loadKit to avoid
        // startNewFlow clearing the data that restoreFromBackup just loaded.
        if (state.isLanding) {
          actions.startFlow('items-first', 'manual');
          actions.restoreFromBackup(backup.fullState, 'items-first');
        } else {
          actions.restoreFromBackup(backup.fullState);
        }
        toast.info('Alterações restauradas', {
          description: 'Suas edições não salvas foram recuperadas automaticamente.',
          duration: 5_000,
        });
        return;
      }

      // Case 2: different kit loaded.
      // When backup.kitId is set, navigate to that kit so the content is
      // restored under the correct identity — calling restoreFromBackup here
      // would load the data but keep currentKitId pointing at the current kit,
      // causing auto-save to overwrite it after 5 s.
      toast.warning('Edições não salvas de outro kit', {
        description: 'Você fechou o Kit Maker com edições pendentes em outro kit.',
        action: {
          label: backup.kitId ? 'Reabrir kit' : 'Restaurar edições',
          onClick: () => {
            if (backup.kitId) {
              actions.persistUnloadBackup(backup);
              window.location.href = `/montar-kit?kit=${backup.kitId}`;
            } else {
              actions.persistUnloadBackup(backup);
              window.location.href = '/montar-kit';
            }
            toast.dismiss();
          },
        },
        duration: 10_000,
      });
      return;
    }

    // Legacy backup without fullState — navigate to DB version if available.
    if (!backup.kitId) return;
    toast.warning('Alterações não salvas detectadas', {
      description: 'Você fechou o Kit Maker com edições pendentes.',
      action: {
        label: 'Reabrir kit',
        onClick: () => {
          window.location.href = `/montar-kit?kit=${backup.kitId}`;
        },
      },
      duration: 10_000,
    });
  }, [
    state.isHydrating,
    state.templateId,
    state.currentKitId,
    state.autoSavedKitId,
    state.currentRevision,
    state.isLanding,
    actions,
  ]);
}
