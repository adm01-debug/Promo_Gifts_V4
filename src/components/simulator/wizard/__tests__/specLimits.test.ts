import { describe, expect, it } from 'vitest';
import { computeSpecLimits } from '../specLimits';

type Args = Parameters<typeof computeSpecLimits>;
const tecnicas = (lista: Record<string, unknown>[]) => lista as unknown as Args[0];
const local = (dados: Record<string, unknown>) => dados as unknown as Args[1];

describe('limites do passo de especificações', () => {
  it('sem técnica carregada usa o padrão', () => {
    expect(computeSpecLimits(tecnicas([]), local({}))).toEqual({
      anyUsaDimensao: true,
      anyCobraPorCor: true,
      maxColors: 3,
      maxWidth: 50,
      maxHeight: 50,
    });
  });

  it('pega o maior limite entre as técnicas do local', () => {
    const limites = computeSpecLimits(
      tecnicas([
        { cobraPorCor: true, maxColors: 2, efetivaLarguraMax: 8, efetivaAlturaMax: 4 },
        { cobraPorCor: true, maxColors: 6, areaMaxWidth: 10, areaMaxHeight: 3 },
      ]),
      local({ maxWidthCm: 20, maxHeightCm: 20 }),
    );
    expect(limites).toMatchObject({ maxColors: 6, maxWidth: 10, maxHeight: 4 });
  });

  it('técnica que não cobra por cor limita a uma cor; sem dimensão vale o local', () => {
    const limites = computeSpecLimits(
      tecnicas([{ cobraPorCor: false, usaDimensao: false }]),
      local({ maxWidthCm: 12, maxHeightCm: 6 }),
    );
    expect(limites).toMatchObject({
      anyCobraPorCor: false,
      anyUsaDimensao: false,
      maxColors: 1,
      maxWidth: 12,
      maxHeight: 6,
    });
  });
});
