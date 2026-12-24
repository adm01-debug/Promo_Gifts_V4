import { useState } from 'react';
import { KitMakerGuideDialog } from '@/components/kit-builder/KitMakerGuideDialog';
import type { KitMakerGuideChapterId } from '@/lib/kit-builder';

/**
 * Estado + diálogo do guia do Kit Maker. Vive fora de KitBuilderPage para a
 * página ficar abaixo do limite de 500 linhas do gate de tamanho de arquivo.
 */
export function useKitMakerGuide() {
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState<KitMakerGuideChapterId>('items');
  const openGuide = (next: KitMakerGuideChapterId) => {
    setChapter(next);
    setOpen(true);
  };
  const guideDialog = (
    <KitMakerGuideDialog open={open} onOpenChange={setOpen} initialChapter={chapter} />
  );
  return { openGuide, guideDialog };
}