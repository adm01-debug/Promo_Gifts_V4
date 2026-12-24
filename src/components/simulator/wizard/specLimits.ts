/** Limites de especificação (cores/dimensões) derivados das técnicas disponíveis no local. */
import type { UseSimulatorWizardReturn } from '@/hooks/simulator/useSimulatorWizard';

type SelectedLocation = UseSimulatorWizardReturn['selectedLocation'];
type Techniques = NonNullable<SelectedLocation>['availableTechniques'];

export function computeSpecLimits(techniques: Techniques, selectedLocation: SelectedLocation) {
  if (!techniques.length) {
    return {
      anyUsaDimensao: true,
      anyCobraPorCor: true,
      maxColors: 3,
      maxWidth: 50,
      maxHeight: 50,
    };
  }
  const computedAnyUsaDimensao = techniques.some((t) => t.usaDimensao !== false);
  const computedAnyCobraPorCor = techniques.some((t) => t.cobraPorCor === true);

  const colorTechniques = techniques.filter((t) => t.cobraPorCor === true);
  const computedMaxColors =
    colorTechniques.length > 0 ? Math.max(...colorTechniques.map((t) => t.maxColors || 3)) : 1;

  const dimTechniques = techniques.filter((t) => t.usaDimensao !== false);
  const computedMaxWidth =
    dimTechniques.length > 0
      ? Math.max(
          ...dimTechniques.map(
            (t) => t.efetivaLarguraMax || t.areaMaxWidth || selectedLocation?.maxWidthCm || 50,
          ),
        )
      : selectedLocation?.maxWidthCm || 50;

  const computedMaxHeight =
    dimTechniques.length > 0
      ? Math.max(
          ...dimTechniques.map(
            (t) => t.efetivaAlturaMax || t.areaMaxHeight || selectedLocation?.maxHeightCm || 50,
          ),
        )
      : selectedLocation?.maxHeightCm || 50;

  return {
    anyUsaDimensao: computedAnyUsaDimensao,
    anyCobraPorCor: computedAnyCobraPorCor,
    maxColors: computedMaxColors,
    maxWidth: computedMaxWidth,
    maxHeight: computedMaxHeight,
  };
}
