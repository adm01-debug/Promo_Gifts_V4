// Funções utilitárias para formatação

import type { GroupedPrintArea } from '@/hooks/simulation/useExternalSimulator';
import type { ProductTechnique } from './types';

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value);
}

export function flattenProductTechniques(
  printAreas: GroupedPrintArea[] | undefined,
): ProductTechnique[] {
  if (!printAreas) return [];
  return printAreas.flatMap((area) =>
    area.locations.flatMap((loc) =>
      loc.techniques.map((tech) => ({
        id: tech.id,
        techniqueCode: tech.techniqueCode,
        techniqueName: tech.areaName || tech.techniqueCode,
        componentName: area.componentName,
        locationName: loc.locationName,
        locationCode: loc.locationCode,
        composedCode:
          tech.servCode || `${area.componentCode}.${loc.locationCode}.${tech.techniqueCode}`,
        maxWidth: tech.maxWidth,
        maxHeight: tech.maxHeight,
        maxArea: tech.areaCm2,
        maxColors: tech.maxColors,
        isCurved: tech.isCurved,
        isPrimary: tech.isPrimary,
      })),
    ),
  );
}
