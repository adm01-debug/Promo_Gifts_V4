/** Magazine editor: serial writes, metadata-only autosave and explicit failures. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { magazineService } from '@/services/magazineService';
import { useAuth } from '@/contexts/AuthContext';
import {
  isValidMagazinePageOrder,
  type Magazine,
  type MagazineClientBranding,
  type MagazineContentSettings,
  type MagazineItem,
  type MagazinePageOrder,
  type MagazineTemplateId,
} from '@/types/magazine';
import type { Product } from '@/types/product-catalog';
import { validateBranding } from '@/lib/security/magazine-guard';
import { assertMagazineTransition } from '@/lib/magazine-status-config';
import { EditorPersistence, type EditorPatch } from './editorPersistence';
import { isMagazinePageOrderV2 } from './pagination';
import {
  clearMagazineEditorRecovery,
  readMagazineEditorRecovery,
  writeMagazineEditorRecovery,
  type MagazineEditorRecovery,
} from './editorRecovery';

export function useMagazineEditor(id: string | undefined) {
  const { user } = useAuth();
  const [magazine, setMagazine] = useState<Magazine | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brandingErrors, setBrandingErrors] = useState<string[]>([]);
  const [recovery, setRecovery] = useState<MagazineEditorRecovery | null>(null);
  const session = useRef<EditorPersistence | null>(null);
  const recoveryWriterId = useRef(`tab-${globalThis.crypto.randomUUID()}`);
  // A restored recovery can represent independent work from multiple offline
  // tabs. Acknowledge precisely those records only after the merged patch has
  // been persisted successfully.
  const restoredRecoveryWriterIds = useRef<string[] | null>(null);

  useEffect(() => {
    let active = true;
    const writerId = recoveryWriterId.current;
    session.current = null;
    setMagazine(null);
    setLoaded(false);
    setSaving(false);
    setDirty(false);
    setSaveError(null);
    setLoadError(null);
    setBrandingErrors([]);
    setRecovery(null);
    restoredRecoveryWriterIds.current = null;
    if (!id) {
      setLoaded(true);
      return;
    }
    void magazineService
      .get(id)
      .then((fetched) => {
        if (!active) return;
        if (fetched) {
          const current = new EditorPersistence(
            fetched,
            (key, patch, expectedEditVersion) =>
              magazineService.update(key, patch, expectedEditVersion),
            () => {
              if (!active || session.current !== current) return;
              setMagazine(current.magazine);
              setSaving(current.saving);
              setDirty(current.dirty);
              setSaveError(current.error);
              if (user?.id) {
                const pending = current.pendingPatch;
                if (Object.keys(pending).length > 0) {
                  writeMagazineEditorRecovery(
                    user.id,
                    fetched.id,
                    current.magazine.editVersion,
                    pending,
                    window.localStorage,
                    writerId,
                  );
                } else if (!current.dirty && !current.error) {
                  const recoveredWriters = restoredRecoveryWriterIds.current;
                  clearMagazineEditorRecovery(
                    user.id,
                    fetched.id,
                    window.localStorage,
                    recoveredWriters ? [...recoveredWriters, writerId] : writerId,
                  );
                  restoredRecoveryWriterIds.current = null;
                }
              }
            },
            (key) => magazineService.get(key),
          );
          session.current = current;
          if (user?.id && fetched.ownerId === user.id && fetched.status === 'draft') {
            setRecovery(
              readMagazineEditorRecovery(user.id, fetched.id, window.localStorage, fetched),
            );
          }
        }
        setMagazine(fetched);
      })
      .catch(() => {
        if (active)
          setLoadError(
            'Não foi possível carregar a revista. Verifique a conexão e tente novamente.',
          );
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
      const previous = session.current;
      previous?.cancelTimer();
      // Best effort on SPA unmount; browser termination cannot await this.
      // Explicit actions use flushSave and failures remain blocking there.
      // Recuperações já aplicadas saem junto, senão voltam como conflito fantasma.
      const restored = restoredRecoveryWriterIds.current;
      if (previous?.dirty) {
        void previous
          .flush()
          .then(() => {
            if (user?.id) {
              clearMagazineEditorRecovery(
                user.id,
                previous.magazine.id,
                window.localStorage,
                restored ? [...restored, writerId] : writerId,
              );
            }
          })
          .catch(() => undefined);
      }
    };
  }, [id, user?.id]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!session.current?.dirty && !session.current?.error) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // CRITICAL FIX: EditorPersistence.edit updates its snapshot immediately,
  // before React batches setState. Never replace this with effect-only ref sync.
  const persist = useCallback(
    (patch: EditorPatch) => {
      const current = session.current;
      if (!current) return;
      if (current.magazine.ownerId !== user?.id || current.magazine.status !== 'draft') {
        const message = 'Somente o proprietário pode editar uma revista em rascunho.';
        current.error = message;
        setSaveError(message);
        return;
      }
      current.edit(patch);
    },
    [user?.id],
  );
  const flushSave = useCallback(async () => {
    const current = session.current;
    if (!current) throw new Error('A revista ainda não foi carregada.');
    await current.flush();
  }, []);
  const restoreRecovery = useCallback(
    (applyOverCurrentVersion = false) => {
      const current = session.current;
      if (!current || !recovery || !user?.id) return false;
      if (recovery.baseEditVersion !== current.magazine.editVersion && !applyOverCurrentVersion) {
        return false;
      }
      restoredRecoveryWriterIds.current = recovery.writerIds ?? [recovery.writerId ?? 'legacy'];
      current.edit(recovery.patch);
      setRecovery(null);
      return true;
    },
    [recovery, user?.id],
  );
  const discardRecovery = useCallback(() => {
    const current = session.current;
    if (current && user?.id) {
      clearMagazineEditorRecovery(
        user.id,
        current.magazine.id,
        window.localStorage,
        recovery?.writerIds ?? recovery?.writerId,
      );
    }
    setRecovery(null);
  }, [recovery?.writerId, recovery?.writerIds, user?.id]);
  const setTitle = useCallback((title: string) => persist({ title }), [persist]);
  const setSubtitle = useCallback((subtitle: string) => persist({ subtitle }), [persist]);
  const setTemplate = useCallback(
    (templateId: MagazineTemplateId) => persist({ templateId }),
    [persist],
  );
  const setBranding = useCallback(
    (patch: Partial<MagazineClientBranding>) => {
      const current = session.current?.magazine;
      if (!current) return;
      const merged = {
        ...current.branding,
        ...patch,
        colors: patch.colors
          ? { ...current.branding.colors, ...patch.colors }
          : current.branding.colors,
      };
      const { isValid, errors, sanitized } = validateBranding(merged);
      if (!isValid) {
        setBrandingErrors(errors);
        return;
      }
      setBrandingErrors([]);
      persist({ branding: { ...merged, ...sanitized } });
    },
    [persist],
  );
  const setContent = useCallback(
    (patch: Partial<MagazineContentSettings>) => {
      const current = session.current?.magazine;
      if (!current) return;
      const editorPatch: EditorPatch = { content: { ...current.content, ...patch } };
      if (
        isMagazinePageOrderV2(current.pageOrder) &&
        ('introText' in patch || 'closingText' in patch)
      ) {
        const previousIntro = current.content.introText ?? '';
        const previousClosing = current.content.closingText ?? '';
        editorPatch.pageOrder = {
          version: 2,
          pages: current.pageOrder.pages.map((page) => {
            if (
              page.kind === 'institutional' &&
              'introText' in patch &&
              (!page.body || page.body === previousIntro)
            ) {
              return { ...page, body: patch.introText ?? '' };
            }
            if (
              (page.kind === 'contact' || page.kind === 'back-cover') &&
              'closingText' in patch &&
              (!page.body || page.body === previousClosing)
            ) {
              return { ...page, body: patch.closingText ?? '' };
            }
            return page;
          }),
        };
      }
      persist(editorPatch);
    },
    [persist],
  );
  const setPageOrder = useCallback(
    (pageOrder: MagazinePageOrder) => {
      if (!isValidMagazinePageOrder(pageOrder)) {
        setSaveError('Ordem de páginas inválida.');
        return;
      }
      persist({ pageOrder });
    },
    [persist],
  );
  const mutate = useCallback(
    async (
      action: (key: string, expectedEditVersion: number) => Promise<Magazine | null>,
      allowedStatuses: Magazine['status'][],
    ) => {
      const current = session.current;
      if (!current) throw new Error('A revista ainda não foi carregada.');
      if (current.magazine.ownerId !== user?.id) {
        throw new Error('Somente o proprietário pode alterar esta revista.');
      }
      if (!allowedStatuses.includes(current.magazine.status)) {
        throw new Error('O estado atual da revista não permite esta operação.');
      }
      return current.mutate(action);
    },
    [user?.id],
  );
  // Transições de status (publish/unpublish/archive/reactivate) passam pela
  // máquina de magazine-status-config.ts — SSOT das transições válidas.
  const transitionTo = useCallback(
    async (
      action: (key: string, expectedEditVersion: number) => Promise<Magazine | null>,
      targetStatus: Magazine['status'],
    ) => {
      const current = session.current;
      if (!current) throw new Error('A revista ainda não foi carregada.');
      if (current.magazine.ownerId !== user?.id) {
        throw new Error('Somente o proprietário pode alterar esta revista.');
      }
      assertMagazineTransition(current.magazine.status, targetStatus);
      return current.mutate(action);
    },
    [user?.id],
  );
  const addProducts = useCallback(
    async (products: Product[]) => {
      await mutate(
        (key, expected) => magazineService.addProducts(key, products, expected),
        ['draft'],
      );
    },
    [mutate],
  );
  const removeItem = useCallback(
    async (itemId: string) => {
      await mutate((key, expected) => magazineService.removeItem(key, itemId, expected), ['draft']);
    },
    [mutate],
  );
  const removeItems = useCallback(
    async (itemIds: string[]) => {
      await mutate(
        (key, expected) => magazineService.removeItems(key, itemIds, expected),
        ['draft'],
      );
    },
    [mutate],
  );
  const reorderItems = useCallback(
    (orderedIds: string[]) =>
      mutate((key, expected) => magazineService.reorderItems(key, orderedIds, expected), ['draft']),
    [mutate],
  );
  const updateItem = useCallback(
    async (itemId: string, patch: Partial<MagazineItem>) => {
      await mutate(
        (key, expected) => magazineService.updateItem(key, itemId, patch, expected),
        ['draft'],
      );
    },
    [mutate],
  );
  const publish = useCallback(
    () => transitionTo((key, expected) => magazineService.publish(key, expected), 'published'),
    [transitionTo],
  );
  const unpublish = useCallback(async () => {
    await transitionTo((key, expected) => magazineService.unpublish(key, expected), 'draft');
  }, [transitionTo]);
  const archive = useCallback(
    () => transitionTo((key, expected) => magazineService.archive(key, expected), 'archived'),
    [transitionTo],
  );
  const reactivate = useCallback(
    () => transitionTo((key, expected) => magazineService.reactivate(key, expected), 'draft'),
    [transitionTo],
  );

  return {
    magazine,
    loaded,
    saving,
    dirty,
    saveError,
    loadError,
    recoveryAvailable: recovery !== null,
    recoveryConflict: Boolean(
      recovery && magazine && recovery.baseEditVersion !== magazine.editVersion,
    ),
    recoverySavedAt: recovery?.savedAt ?? null,
    restoreRecovery,
    discardRecovery,
    flushSave,
    isOwner: Boolean(magazine && magazine.ownerId === user?.id),
    canEdit: Boolean(magazine && magazine.ownerId === user?.id && magazine.status === 'draft'),
    setTitle,
    setSubtitle,
    setTemplate,
    setBranding,
    brandingErrors,
    setContent,
    setPageOrder,
    addProducts,
    removeItem,
    removeItems,
    reorderItems,
    updateItem,
    publish,
    unpublish,
    archive,
    reactivate,
  };
}
