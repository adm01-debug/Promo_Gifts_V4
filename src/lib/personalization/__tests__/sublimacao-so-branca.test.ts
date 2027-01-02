import { describe, expect, it } from 'vitest';
import {
  MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA,
  findSublimacaoEmPecaColorida,
  isPecaBranca,
  isTecnicaSublimacao,
  normalizarNomeCor,
  validarSublimacaoEmPecaBranca,
} from '../sublimacao-so-branca';

describe('E575 - sublimação só em peça branca', () => {
  describe('isPecaBranca (normalização exata)', () => {
    it('aceita branco em variações de caixa, espaços e acento de classificação', () => {
      expect(isPecaBranca('Branco')).toBe(true);
      expect(isPecaBranca('  BRANCO  ')).toBe(true);
      expect(isPecaBranca('branco')).toBe(true);
      expect(isPecaBranca('Bran co')).toBe(true);
    });

    it('recusa cores dúbias e peças sem cor', () => {
      for (const cor of ['Branco Gelo', 'Gelo', 'Off White', 'Off-white', 'Cru', 'Cinza', 'Transparente', 'Branca', '', '   ', null, undefined]) {
        expect(isPecaBranca(cor)).toBe(false);
      }
    });

    it('normaliza acentos e espaços', () => {
      expect(normalizarNomeCor('  Branco   Gelo ')).toBe('BRANCO GELO');
      expect(normalizarNomeCor('São Paulo')).toBe('SAO PAULO');
    });
  });

  describe('isTecnicaSublimacao', () => {
    it('identifica pelo grupo (com e sem acento)', () => {
      expect(isTecnicaSublimacao({ grupoTecnica: 'SUBLIMACAO' })).toBe(true);
      expect(isTecnicaSublimacao({ grupoTecnica: 'Sublimação' })).toBe(true);
      expect(isTecnicaSublimacao({ grupo_tecnica: 'Sublimacao' })).toBe(true);
    });

    it('identifica pelo código', () => {
      expect(isTecnicaSublimacao({ techniqueCode: 'SUBL-01' })).toBe(true);
      expect(isTecnicaSublimacao({ codigo_tabela: 'subl-02' })).toBe(true);
      expect(isTecnicaSublimacao({ techniqueCode: 'LASER-01' })).toBe(false);
    });

    it('identifica pelo nome', () => {
      expect(isTecnicaSublimacao({ techniqueName: 'Sublimação Full Color' })).toBe(true);
      expect(isTecnicaSublimacao({ tecnica_nome: 'SUBLIMAÇÃO 3D' })).toBe(true);
      expect(isTecnicaSublimacao({ tecnica_nome: 'Serigrafia' })).toBe(false);
    });

    it('técnica ausente não é sublimação', () => {
      expect(isTecnicaSublimacao(null)).toBe(false);
      expect(isTecnicaSublimacao({})).toBe(false);
    });
  });

  describe('validarSublimacaoEmPecaBranca', () => {
    const sub = { techniqueId: 't1', techniqueName: 'Sublimação', grupoTecnica: 'SUBLIMACAO', techniqueCode: 'SUBL-01' };

    it('recusa sublimação em cor não branca com a mensagem fixa', () => {
      expect(validarSublimacaoEmPecaBranca(sub, 'Azul')).toEqual({
        permitido: false,
        motivo: MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA,
      });
      expect(validarSublimacaoEmPecaBranca(sub, null).permitido).toBe(false);
    });

    it('permite sublimação em peça branca', () => {
      expect(validarSublimacaoEmPecaBranca(sub, 'Branco')).toEqual({ permitido: true });
    });

    it('técnica que não é sublimação é sempre permitida em qualquer cor', () => {
      expect(validarSublimacaoEmPecaBranca({ techniqueName: 'Laser' }, 'Preto')).toEqual({ permitido: true });
      expect(validarSublimacaoEmPecaBranca({ techniqueName: 'Bordado' }, null)).toEqual({ permitido: true });
    });
  });

  describe('findSublimacaoEmPecaColorida', () => {
    const item = (colorName: string | null, techniqueName = 'Sublimação') => ({
      product_name: 'Caneca',
      color_name: colorName,
      personalizations: [{ technique_id: 't1', technique_name: techniqueName }],
    });

    it('acha apenas itens com sublimação em peça não branca', () => {
      const itens = [item('Azul'), item('Branco'), item('Preto', 'Laser'), { product_name: 'Sem pers', color_name: 'Verde', personalizations: [] }];
      expect(findSublimacaoEmPecaColorida(itens).map((i) => i.color_name)).toEqual(['Azul']);
    });
  });
});
