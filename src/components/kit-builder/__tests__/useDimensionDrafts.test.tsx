import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { KitItemPersonalization } from '@/lib/kit-builder/types';
import { useDimensionDrafts } from '../useDimensionDrafts';

function setup(limits: { width: number; height: number }) {
  return renderHook(
    ({ width, height }: { width: number; height: number }) => {
      const [personalization, setPersonalization] = useState<KitItemPersonalization>({
        enabled: true,
        techniqueId: 'tech-a',
      });
      const dims = useDimensionDrafts(personalization, setPersonalization, width, height);
      return { personalization, ...dims };
    },
    { initialProps: limits },
  );
}

describe('useDimensionDrafts', () => {
  it('guarda o valor limitado, mantém o digitado e sinaliza a pendência quando passa do máximo', () => {
    const { result } = setup({ width: 8, height: 5 });

    act(() => result.current.handleDimensionChange('width', '20,5'));

    expect(result.current.widthDraft).toBe('20,5');
    expect(result.current.personalization.width).toBe(8);
    expect(result.current.widthError).toMatch(/passa do máximo de 8 cm/);
    expect(result.current.personalization.dimensionIssue).toMatch(/largura/);
  });

  it('limpa a pendência quando a medida volta para dentro do limite', () => {
    const { result } = setup({ width: 8, height: 5 });

    act(() => result.current.handleDimensionChange('width', '20'));
    act(() => result.current.handleDimensionChange('width', '7,5'));

    expect(result.current.personalization.width).toBe(7.5);
    expect(result.current.widthError).toBeNull();
    expect(result.current.personalization.dimensionIssue).toBeUndefined();
  });

  it('ao trocar para técnica de limite maior, o valor guardado acompanha o digitado', () => {
    const { result, rerender } = setup({ width: 8, height: 5 });

    act(() => result.current.handleDimensionChange('width', '12'));
    expect(result.current.personalization.width).toBe(8);

    rerender({ width: 15, height: 5 });

    expect(result.current.personalization.width).toBe(12);
    expect(result.current.widthDraft).toBe('12');
    expect(result.current.widthError).toBeNull();
    expect(result.current.personalization.dimensionIssue).toBeUndefined();
  });

  it('ao trocar para técnica de limite menor, volta a apontar o excesso e mantém o valor limitado', () => {
    const { result, rerender } = setup({ width: 15, height: 5 });

    act(() => result.current.handleDimensionChange('width', '12'));
    expect(result.current.personalization.width).toBe(12);

    rerender({ width: 8, height: 5 });

    expect(result.current.personalization.width).toBe(8);
    expect(result.current.widthDraft).toBe('12');
    expect(result.current.personalization.dimensionIssue).toMatch(/passa do máximo de 8 cm/);
  });
});
