import { describe, expect, it } from 'vitest';
import { hasSublimationConflict, tableCodeFromNotes } from '../sublimationRule';

const g = (codigo: string) => ({ notes: `Frente — ${codigo} | 10×5cm` });

describe('sublimação exclusiva', () => {
  it('lê o código da tabela na observação', () => {
    expect(tableCodeFromNotes('Frente — SUBL-CAN1-01')).toBe('SUBL-CAN1-01');
    expect(tableCodeFromNotes(null)).toBe('');
  });

  it('não combina com as técnicas que o banco recusa', () => {
    for (const codigo of [
      'SERI-01',
      'SERITEX-01',
      'DTF-01',
      'TAMPO-01',
      'FIBER-PL-01',
      'BORD-01',
    ]) {
      expect(hasSublimationConflict([g('SUBL-CAN1-01'), g(codigo)])).toBe(true);
    }
  });

  it('duas sublimações ou sublimação com etiqueta podem', () => {
    expect(hasSublimationConflict([g('SUBL-CAN1-01'), g('SUBL-CAN2-01')])).toBe(false);
    expect(hasSublimationConflict([g('SUBL-CAN1-01'), g('ETIQ-01')])).toBe(false);
    expect(hasSublimationConflict([g('SERI-01'), g('FIBER-PL-01')])).toBe(false);
  });
});
