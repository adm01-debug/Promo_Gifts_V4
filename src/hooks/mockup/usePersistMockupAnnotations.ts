/**
 * Grava no registro do histórico as anotações feitas DEPOIS de o mockup ser
 * salvo (marcar, escrever e apagar). Ficam em `area_config.annotations`.
 */
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { untypedFrom } from '@/lib/supabase-untyped';
import { logger } from '@/lib/logger';

export interface MockupAnnotationRecord {
  id: string;
  x: number;
  y: number;
  text: string;
}

export async function updateMockupAnnotations(
  recordId: string,
  userId: string,
  annotations: MockupAnnotationRecord[],
): Promise<void> {
  const { data, error } = await untypedFrom('generated_mockups')
    .select('area_config')
    .eq('id', recordId)
    .eq('user_id', userId)
    .single();
  if (error) throw error;
  const { error: updateError } = await untypedFrom('generated_mockups')
    .update({
      area_config: {
        ...(data?.area_config ?? {}),
        annotations: annotations.length > 0 ? annotations : null,
      },
    })
    .eq('id', recordId)
    .eq('user_id', userId);
  if (updateError) throw updateError;
}

interface Params {
  recordId: string | null;
  userId: string | undefined;
  /** Imagem exibida: anotação feita numa imagem não vai para o registro de outra. */
  imageUrl: string | null;
  annotations: MockupAnnotationRecord[];
}

export function usePersistMockupAnnotations({ recordId, userId, imageUrl, annotations }: Params) {
  const owner = useRef({ annotations, imageUrl });
  const persisted = useRef(new Map<string, string>());
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    if (owner.current.annotations !== annotations) owner.current = { annotations, imageUrl };
    if (!recordId || !userId || owner.current.imageUrl !== imageUrl) return;
    const kept = annotations.filter((a) => a.text.trim());
    const next = JSON.stringify(kept);
    if ((persisted.current.get(recordId) ?? '[]') === next) return;
    persisted.current.set(recordId, next);
    // Em fila: duas edições seguidas não podem chegar fora de ordem.
    queue.current = queue.current
      .then(() => updateMockupAnnotations(recordId, userId, kept))
      .catch((error: unknown) => {
        persisted.current.delete(recordId);
        logger.error('[usePersistMockupAnnotations] falha ao gravar anotações', error);
        toast.error('A anotação não foi salva no histórico. Edite a nota para tentar de novo.');
      });
  }, [recordId, userId, imageUrl, annotations]);
}
