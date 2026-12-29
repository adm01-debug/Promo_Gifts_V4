import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KitMakerGuideDialog } from '@/components/kit-builder/KitMakerGuideDialog';
import { KIT_MAKER_GUIDE_CHAPTERS, type KitMakerGuideChapterId } from '@/lib/kit-builder';

/**
 * Estado + diálogo do guia do Kit Maker. Vive fora de KitBuilderPage para a
 * página ficar abaixo do limite de 500 linhas do gate de tamanho de arquivo.
 */
export function useKitMakerGuide() {
  // `?guia=<capítulo>` abre o guia direto, para mandar o link a alguém.
  const [searchParams] = useSearchParams();
  const requested = KIT_MAKER_GUIDE_CHAPTERS.find((c) => c.id === searchParams.get('guia'))?.id;
  const [open, setOpen] = useState(!!requested);
  const [chapter, setChapter] = useState<KitMakerGuideChapterId>(requested ?? 'items');
  const openGuide = (next: KitMakerGuideChapterId) => {
    setChapter(next);
    setOpen(true);
  };
  const guideDialog = (
    <KitMakerGuideDialog open={open} onOpenChange={setOpen} initialChapter={chapter} />
  );
  return { openGuide, guideDialog };
}