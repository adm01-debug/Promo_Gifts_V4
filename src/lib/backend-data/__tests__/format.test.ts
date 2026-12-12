import { describe, expect, it } from 'vitest';
import { linhasParaCsv } from '../format';

describe('linhasParaCsv', () => {
  it('neutraliza células de texto que começam com fórmula', () => {
    const csv = linhasParaCsv(
      ['a'],
      [{ a: '=1+1' }, { a: '@SUM(A1)' }, { a: '-2+3' }, { a: '+9' }],
    );
    expect(csv.split('\n').slice(1)).toEqual(["'=1+1", "'@SUM(A1)", "'-2+3", "'+9"]);
  });

  it('não altera números negativos nem texto comum', () => {
    const csv = linhasParaCsv(['a', 'b'], [{ a: -5, b: 'ok' }]);
    expect(csv.split('\n')[1]).toBe('-5;ok');
  });

  it('mantém o escape de aspas e ponto e vírgula', () => {
    const csv = linhasParaCsv(['a'], [{ a: 'x;"y"' }]);
    expect(csv.split('\n')[1]).toBe('"x;""y"""');
  });
});
