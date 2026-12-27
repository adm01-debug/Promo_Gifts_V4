import { describe, expect, it } from 'vitest';
import { buildReason, type SinaisDeEncaixe } from '../buildReason';

const sinais: SinaisDeEncaixe = {
  cor: false,
  estoque: true,
  giro: false,
  gravacao: true,
  novidade: false,
  preco: false,
  ramo: false,
};

describe('motivo do Encaixe com o histórico do cliente', () => {
  it('abre a frase com o que já foi orçado', () => {
    expect(buildReason(sinais, { jaOrcado: { vezes: 2, ultimaEm: '2026-11-03T10:00:00Z' } })).toBe(
      'Já orçado para este cliente 2 vezes (último em 11/2026) · aceita gravação · pronta entrega',
    );
  });

  it('sem histórico a frase não muda', () => {
    expect(buildReason(sinais, { jaOrcado: null })).toBe('Aceita gravação · pronta entrega');
    expect(buildReason(sinais, { jaOrcado: { vezes: 0, ultimaEm: null } })).toBe(
      'Aceita gravação · pronta entrega',
    );
  });
});
