import { useCallback, useRef, useState } from 'react';
import {
  classifyTechnique,
  type TechniqueColorConfig,
} from '@/components/mockup/techniqueColorUtils';
import { logoLimitWarnings, type LogoLimitArea } from '@/hooks/mockup/mockupGeneratorModel';

interface ColorLimitInput {
  techniqueName?: string;
  techniqueCode?: string | null;
  /** Máximo de cores da técnica; vazio ou zero = sem limite cadastrado. */
  maxColors?: number | null;
  detectedColors: number;
  config?: TechniqueColorConfig | null;
}

/**
 * A arte tem mais cores do que a técnica imprime? Laser vira um tom só, e na serigrafia
 * configurada a pessoa já escolheu as cores: nesses casos quem manda é a escolha.
 */
export function colorLimitExceeded(input: ColorLimitInput): boolean {
  const { maxColors, detectedColors, config } = input;
  if (!maxColors || maxColors <= 0) return false;
  const category = classifyTechnique(input.techniqueName, input.techniqueCode);
  if (category === 'laser') return false;
  const used = category === 'serigrafia' && config?.colorCount ? config.colorCount : detectedColors;
  return used > maxColors;
}

interface GeneratorSlice<T> {
  selectedTechnique: {
    name: string;
    code?: string | null;
    maxColors?: number | null;
    maxHeight?: number | null;
    maxWidth?: number | null;
  } | null;
  logoColorAnalysis: { colors: readonly unknown[] };
  techniqueColorConfig?: TechniqueColorConfig | null;
  personalizationAreas?: readonly (LogoLimitArea & { logoPreview?: string | null })[];
  generateMockup: () => Promise<T | undefined>;
}

/** Segura o "Gerar" até a pessoa confirmar quando a arte passa do limite de cores ou de medida. */
export function useColorLimitConfirm<T>({
  selectedTechnique,
  logoColorAnalysis,
  techniqueColorConfig,
  personalizationAreas,
  generateMockup: generate,
}: GeneratorSlice<T>) {
  const [open, setOpen] = useState(false);
  const answerRef = useRef<((proceed: boolean) => void) | null>(null);
  const colorExceeded = colorLimitExceeded({
    techniqueName: selectedTechnique?.name,
    techniqueCode: selectedTechnique?.code,
    maxColors: selectedTechnique?.maxColors,
    detectedColors: logoColorAnalysis.colors.length,
    config: techniqueColorConfig,
  });
  const sizeWarnings = logoLimitWarnings(
    (personalizationAreas ?? []).filter((area) => area.logoPreview),
    selectedTechnique,
  );
  const exceeded = colorExceeded || sizeWarnings.length > 0;

  const answer = useCallback((proceed: boolean) => {
    setOpen(false);
    answerRef.current?.(proceed);
    answerRef.current = null;
  }, []);

  const guardedGenerate = useCallback(async (): Promise<T | undefined> => {
    if (exceeded) {
      answerRef.current?.(false);
      const proceed = await new Promise<boolean>((resolve) => {
        answerRef.current = resolve;
        setOpen(true);
      });
      if (!proceed) return undefined;
    }
    return generate();
  }, [exceeded, generate]);

  return { generate: guardedGenerate, open, answer, colorExceeded, sizeWarnings };
}
