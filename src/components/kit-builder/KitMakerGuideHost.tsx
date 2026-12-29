import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KitMakerGuideDialog } from '@/components/kit-builder/KitMakerGuideDialog';
import { getKitMakerGuideChapter, type KitMakerGuideChapterId } from '@/lib/kit-builder';

/**
 * Estado + diálogo do guia do Kit Maker. Vive fora de KitBuilderPage para a
 * página ficar abaixo do limite de 500 linhas do gate de tamanho de arquivo.
 */
export function useKitMakerGuide() {
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState<KitMakerGuideChapterId>('items');
  const [searchParams, setSearchParams] = useSearchParams();

  // Link direto (?guia=resumo) abre o cap?tulo pedido; o par?metro sai da URL
  // depois de consumido para o recarregamento n?o reabrir o guia.
  useEffect(() => {
    const requested = searchParams.get('guia');
    if (!requested) return;
    const nextSearch = new URLSearchParams(searchParams);
    nextSearch.delete('guia');
    setSearchParams(nextSearch, { replace: true });
    const target = getKitMakerGuideChapter(requested as KitMakerGuideChapterId);
    if (target) openGuide(target.id);
    // openGuide ? est?vel o suficiente: s? fecha sobre os setters locais.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openGuide = (next: KitMakerGuideChapterId) => {
    setChapter(next);
    setOpen(true);
  };
  const guideDialog = (
    <KitMakerGuideDialog open={open} onOpenChange={setOpen} initialChapter={chapter} />
  );
  return { openGuide, guideDialog };
}