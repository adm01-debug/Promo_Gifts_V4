/**
 * Limites de cada área pela técnica escolhida. O cadastro traz um limite por
 * técnica em cada local; sem a técnica ali, vale o maior do local.
 */
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { PersonalizationArea } from '@/components/mockup/MultiAreaManager';
import type { CustomizationOption } from '@/hooks/mockup/useMockupTechniques';

export function areaLimits(options: CustomizationOption[], techniqueName?: string) {
  const wanted = techniqueName?.trim().toLowerCase();
  const own = options.filter((o) => o.tecnica_nome?.trim().toLowerCase() === wanted);
  const source = own.length ? own : options;
  const largest = (values: number[]) => {
    const known = values.filter(Boolean);
    return known.length ? Math.max(...known) : null;
  };
  return {
    maxWidthCm: largest(source.map((o) => o.efetiva_largura_max || o.max_width || 0)),
    maxHeightCm: largest(source.map((o) => o.efetiva_altura_max || o.max_height || 0)),
    maxColors: largest(source.map((o) => o.max_cores || 0)),
  };
}

export function useAreaTechniqueLimits(
  locations: readonly { location_name: string; options?: CustomizationOption[] }[] | undefined,
  techniqueName: string | undefined,
  areas: PersonalizationArea[],
  setAreas: Dispatch<SetStateAction<PersonalizationArea[]>>,
) {
  // Áreas recriadas (outro produto, rascunho, histórico) também recebem o limite.
  const areaKey = areas.map((area) => area.id).join();

  // Texto em vez da lista: o efeito só roda quando algum limite muda de fato.
  const signature = JSON.stringify(
    techniqueName
      ? (locations ?? []).map((location) => ({
          name: location.location_name,
          limits: areaLimits(location.options ?? [], techniqueName),
        }))
      : [],
  );

  useEffect(() => {
    const byLocation: { name: string; limits: ReturnType<typeof areaLimits> }[] =
      JSON.parse(signature);
    if (!byLocation.length) return;
    setAreas((prev) => {
      let changed = false;
      const next = prev.map((area) => {
        const limits = byLocation.find((l) => l.name === area.name)?.limits;
        if (!limits) return area;
        const same =
          (area.maxWidthCm ?? null) === limits.maxWidthCm &&
          (area.maxHeightCm ?? null) === limits.maxHeightCm &&
          (area.maxColors ?? null) === limits.maxColors;
        if (same) return area;
        changed = true;
        return { ...area, ...limits };
      });
      return changed ? next : prev;
    });
  }, [signature, areaKey, setAreas]);
}
