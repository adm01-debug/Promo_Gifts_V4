/**
 * `/montar-kit?template=ID`: abre um modelo do sistema no montador para quem
 * pode editá-lo (mesma regra da RLS de `kit_templates`).
 */
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
import { logger } from '@/lib/logger';

type Snapshot = NonNullable<ReturnType<typeof toSavedKitSnapshot>>;

export function useKitTemplateMode(
  templateParam: string | null,
  onLoad: (snapshot: Snapshot) => void,
) {
  const { isSupervisorOrAbove } = useAuth();
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  const wanted = templateParam && isSupervisorOrAbove ? templateParam : null;

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    const fail = (reason: unknown) => {
      logger.warn('[kit-builder] Template could not be opened:', wanted, reason);
      toast.error('Não foi possível abrir este modelo de kit.');
      setFailedId(wanted);
    };
    void supabase
      .from('kit_templates')
      .select('*')
      .eq('id', wanted)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        const snapshot =
          data &&
          toSavedKitSnapshot({ ...data, is_favorite: false, kit_quantity: 1, kit_type: 'montado' });
        if (!snapshot) {
          fail(error?.message ?? 'missing or invalid');
          return;
        }
        onLoadRef.current(snapshot);
        setLoadedId(wanted);
      });
    return () => {
      cancelled = true;
    };
  }, [wanted]);

  return {
    /** Definido só depois de carregado: é o que libera "Atualizar template". */
    templateId: wanted && loadedId === wanted ? wanted : undefined,
    isLoadingTemplate: !!wanted && loadedId !== wanted && failedId !== wanted,
  };
}
