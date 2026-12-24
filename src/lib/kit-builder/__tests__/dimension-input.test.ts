/**
 * Medida de gravação acima do máximo da técnica: avisa e bloqueia em vez de
 * cortar em silêncio.
 */
import { describe, expect, it } from 'vitest';
import {
  clampDimensionValue,
  combineDimensionMessages,
  dimensionLimitMessage,
  parseDimensionInput,
} from '@/lib/kit-builder/dimension-input';

describe('parseDimensionInput', () => {
  it('aceita vírgula como separador decimal sem truncar', () => {
    expect(parseDimensionInput('20,5')).toBe(20.5);
    expect(parseDimensionInput('8.25')).toBe(8.25);
  });

  it('descarta vazio, zero, negativo e texto', () => {
    expect(parseDimensionInput('   ')).toBeUndefined();
    expect(parseDimensionInput('0')).toBeUndefined();
    expect(parseDimensionInput('-4')).toBeUndefined();
    expect(parseDimensionInput('abc')).toBeUndefined();
  });
});

describe('dimensionLimitMessage', () => {
  it('não reclama de medida dentro do limite', () => {
    expect(dimensionLimitMessage('8', 8, 'largura')).toBeNull();
    expect(dimensionLimitMessage('7,9', 8, 'largura')).toBeNull();
    expect(dimensionLimitMessage('', 8, 'largura')).toBeNull();
  });

  it('avisa quando a medida passa do máximo, mostrando o valor digitado', () => {
    const message = dimensionLimitMessage('20', 8, 'largura');
    expect(message).toContain('20');
    expect(message).toContain('máximo de 8 cm');
  });

  it('avisa quando o texto não é número', () => {
    expect(dimensionLimitMessage('vinte', 8, 'altura')).toContain('Informe a altura');
  });
});

describe('clampDimensionValue', () => {
  it('mantém o valor digitado dentro do limite para o cálculo do preço', () => {
    expect(clampDimensionValue(20, 8)).toBe(8);
    expect(clampDimensionValue(6, 8)).toBe(6);
    expect(clampDimensionValue(undefined, 8)).toBeUndefined();
  });
});

describe('combineDimensionMessages', () => {
  it('junta os erros dos dois campos e ignora os vazios', () => {
    expect(combineDimensionMessages(null, null)).toBeUndefined();
    expect(combineDimensionMessages('largura longa', null)).toBe('largura longa');
    expect(combineDimensionMessages('largura longa', 'altura longa')).toBe(
      'largura longa altura longa',
    );
  });
});
