import { useEffect, useRef, useState } from 'react';
import type { KitItemPersonalization } from '@/lib/kit-builder/types';
import {
  clampDimensionValue,
  combineDimensionMessages,
  dimensionLimitMessage,
  parseDimensionInput,
} from '@/lib/kit-builder/dimension-input';

/**
 * Medidas de gravação digitadas: o texto fica preservado para não esconder valor acima do
 * limite; o valor guardado (usado no preço) nunca passa do máximo da técnica/área e o
 * excesso vira `dimensionIssue`, que bloqueia a revisão do kit.
 */
export function useDimensionDrafts(
  personalization: KitItemPersonalization,
  onChange: (next: KitItemPersonalization) => void,
  widthLimit: number,
  heightLimit: number,
) {
  const [widthDraft, setWidthDraft] = useState('');
  const [heightDraft, setHeightDraft] = useState('');
  const lastEmittedDimensions = useRef<{ width?: number; height?: number }>({});
  const personalizationRef = useRef(personalization);
  const onChangeRef = useRef(onChange);
  const draftsRef = useRef({ width: widthDraft, height: heightDraft });
  const previousLimitsRef = useRef({ width: widthLimit, height: heightLimit });
  const dimensionIssueRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    personalizationRef.current = personalization;
    onChangeRef.current = onChange;
    draftsRef.current = { width: widthDraft, height: heightDraft };
  });

  useEffect(() => {
    if (lastEmittedDimensions.current.width === personalization.width) return;
    setWidthDraft(personalization.width ? String(personalization.width) : '');
  }, [personalization.width]);

  useEffect(() => {
    if (lastEmittedDimensions.current.height === personalization.height) return;
    setHeightDraft(personalization.height ? String(personalization.height) : '');
  }, [personalization.height]);

  const widthError =
    widthLimit > 0 ? dimensionLimitMessage(widthDraft, widthLimit, 'largura') : null;
  const heightError =
    heightLimit > 0 ? dimensionLimitMessage(heightDraft, heightLimit, 'altura') : null;
  const dimensionIssue = combineDimensionMessages(widthError, heightError);

  // Troca de técnica/área com limite diferente: o valor guardado (que alimenta o preço)
  // volta a acompanhar o que foi digitado, em vez de ficar preso no corte do limite anterior.
  useEffect(() => {
    const previous = previousLimitsRef.current;
    if (previous.width === widthLimit && previous.height === heightLimit) return;
    previousLimitsRef.current = { width: widthLimit, height: heightLimit };
    const current = personalizationRef.current;
    const typedWidth = parseDimensionInput(draftsRef.current.width);
    const typedHeight = parseDimensionInput(draftsRef.current.height);
    const nextWidth =
      widthLimit > 0 && typedWidth !== undefined
        ? clampDimensionValue(typedWidth, widthLimit)
        : current.width;
    const nextHeight =
      heightLimit > 0 && typedHeight !== undefined
        ? clampDimensionValue(typedHeight, heightLimit)
        : current.height;
    if (nextWidth === current.width && nextHeight === current.height) return;
    lastEmittedDimensions.current = { width: nextWidth, height: nextHeight };
    const next = {
      ...current,
      width: nextWidth,
      height: nextHeight,
      estimatedPrice: undefined,
      pricedQuantity: undefined,
      setupCost: undefined,
      totalPrice: undefined,
      generatedMockupUrl: undefined,
    };
    // O efeito da pendência (logo abaixo, no mesmo commit) parte deste valor, não do anterior.
    personalizationRef.current = next;
    onChangeRef.current(next);
  }, [widthLimit, heightLimit]);

  // Repassa a pendência de medida para o builder bloquear a revisão do kit.
  useEffect(() => {
    if (dimensionIssueRef.current === dimensionIssue) return;
    dimensionIssueRef.current = dimensionIssue;
    if (!dimensionIssue && !personalizationRef.current.dimensionIssue) return;
    onChangeRef.current({ ...personalizationRef.current, dimensionIssue });
  }, [dimensionIssue]);

  const handleDimensionChange = (dimension: 'height' | 'width', raw: string) => {
    const limit = dimension === 'width' ? widthLimit : heightLimit;
    const parsed = parseDimensionInput(raw);
    const nextWidth =
      dimension === 'width' ? clampDimensionValue(parsed, limit) : personalization.width;
    const nextHeight =
      dimension === 'height' ? clampDimensionValue(parsed, limit) : personalization.height;
    if (dimension === 'width') setWidthDraft(raw);
    else setHeightDraft(raw);

    const nextWidthError =
      dimension === 'width'
        ? dimensionLimitMessage(raw, limit, 'largura')
        : widthLimit > 0
          ? dimensionLimitMessage(widthDraft, widthLimit, 'largura')
          : null;
    const nextHeightError =
      dimension === 'height'
        ? dimensionLimitMessage(raw, limit, 'altura')
        : heightLimit > 0
          ? dimensionLimitMessage(heightDraft, heightLimit, 'altura')
          : null;

    lastEmittedDimensions.current = { width: nextWidth, height: nextHeight };
    onChange({
      ...personalization,
      width: nextWidth,
      height: nextHeight,
      dimensionIssue: combineDimensionMessages(nextWidthError, nextHeightError),
      estimatedPrice: undefined,
      pricedQuantity: undefined,
      setupCost: undefined,
      totalPrice: undefined,
      generatedMockupUrl: undefined,
    });
  };

  return { widthDraft, heightDraft, widthError, heightError, handleDimensionChange };
}
