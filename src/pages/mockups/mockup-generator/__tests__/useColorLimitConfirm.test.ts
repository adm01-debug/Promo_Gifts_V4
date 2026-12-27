import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { colorLimitExceeded, useColorLimitConfirm } from '../useColorLimitConfirm';

const silk = { techniqueName: 'Silk Screen', maxColors: 2, detectedColors: 4 };

describe('colorLimitExceeded', () => {
  it.each([
    ['silk sem cores escolhidas', silk, true],
    [
      'silk com cores escolhidas dentro do limite',
      { ...silk, config: { category: 'serigrafia' as const, colorCount: 2 } },
      false,
    ],
    ['laser, que vira um tom só', { ...silk, techniqueName: 'Laser CO2', maxColors: 1 }, false],
    ['técnica sem limite cadastrado', { ...silk, maxColors: null }, false],
    ['no limite exato', { ...silk, detectedColors: 2 }, false],
  ])('%s', (_caso, input, esperado) => {
    expect(colorLimitExceeded(input)).toBe(esperado);
  });
});

const generator = (colors: number, generateMockup: () => Promise<unknown>) => ({
  selectedTechnique: { name: 'Silk Screen', code: null, maxColors: 2 },
  logoColorAnalysis: { colors: Array.from({ length: colors }) },
  techniqueColorConfig: null,
  generateMockup,
});

describe('useColorLimitConfirm', () => {
  it('dentro do limite gera direto', async () => {
    const generate = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useColorLimitConfirm(generator(1, generate)));
    await act(() => result.current.generate());
    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.current.open).toBe(false);
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('acima do limite espera a resposta (%s)', async (proceed, chamadas) => {
    const generate = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useColorLimitConfirm(generator(4, generate)));

    let pending: Promise<unknown> = Promise.resolve();
    act(() => {
      pending = result.current.generate();
    });
    expect(result.current.open).toBe(true);
    expect(generate).not.toHaveBeenCalled();

    await act(async () => {
      result.current.answer(proceed);
      await pending;
    });
    expect(generate).toHaveBeenCalledTimes(chamadas);
    expect(result.current.open).toBe(false);
  });

  it('logo acima do limite da técnica também pede confirmação', async () => {
    const generate = vi.fn().mockResolvedValue({ ok: true });
    const base = generator(1, generate);
    const { result } = renderHook(() =>
      useColorLimitConfirm({
        ...base,
        selectedTechnique: { ...base.selectedTechnique, maxWidth: 5, maxHeight: 5 },
        personalizationAreas: [
          { name: 'Frente', logoWidth: 8, logoHeight: 3, logoPreview: 'logo.png' },
        ],
      }),
    );

    let pending: Promise<unknown> = Promise.resolve();
    act(() => {
      pending = result.current.generate();
    });
    expect(result.current.open).toBe(true);
    expect(result.current.sizeWarnings).toEqual([
      '"Frente": logo 8.0 cm excede o limite de 5 cm de largura.',
    ]);
    expect(generate).not.toHaveBeenCalled();

    await act(async () => {
      result.current.answer(false);
      await pending;
    });
    expect(generate).not.toHaveBeenCalled();
  });
});
