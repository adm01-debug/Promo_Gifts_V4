import { useKitMakerGuide } from '@/components/kit-builder/KitMakerGuideHost';

/** Abre o capítulo de IA do guia do Kit Maker por cima do diálogo atual. */
export function KitAIGuideLink() {
  const { openGuide, guideDialog } = useKitMakerGuide();

  return (
    <>
      <button
        type="button"
        className="underline underline-offset-2"
        onClick={() => openGuide('ai')}
      >
        Ver como funciona
      </button>
      {guideDialog}
    </>
  );
}
