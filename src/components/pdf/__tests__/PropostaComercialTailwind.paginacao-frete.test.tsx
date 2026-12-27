/**
 * Proposta de um produto com o bloco de volumes: não pode sair página em branco.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { PropostaComercialTailwind } from '../PropostaComercialTailwind';
import type { ProposalItem, ProposalTemplateData } from '../ProposalHtmlTemplate';
import { computeItemsHash, planFreight } from '@/lib/freight';
import { CAIXAS_PADRAO, SETTINGS_PADRAO } from '@/lib/freight/__tests__/fixtures/boxes';
import { LINHA_CADERNETA } from '@/lib/freight/__tests__/fixtures/items';

const PLANO = planFreight(
  [{ row: LINHA_CADERNETA, quantity: 100 }],
  CAIXAS_PADRAO,
  {
    mixMode: 'misturar',
    computedAt: '2026-03-15T12:00:00.000Z',
    itemsHash: computeItemsHash([{ productId: LINHA_CADERNETA.id, quantity: 100 }]),
  },
  SETTINGS_PADRAO,
);

const ITEM_RICO: ProposalItem = {
  name: 'Caderneta executiva com capa em couro sintético e elástico colorido',
  description:
    'Caderneta com 96 folhas pautadas, marcador de página em cetim, bolso interno e porta caneta.',
  color: 'Azul Royal',
  quantity: 100,
  unitPrice: 30,
  personalizations: [{ technique_name: 'Laser', total_cost: 0 }],
};

function proposta(items: ProposalItem[]): ProposalTemplateData {
  return {
    quoteNumber: '10015/26',
    date: '15/03/2026',
    validUntil: '30/03/2026',
    client: { name: 'Contato ACME', company: 'ACME' },
    seller: { name: 'João Vendedor' },
    items,
    subtotal: 3000,
    shippingType: 'cif',
    total: 3000,
    freightPlan: { status: 'ok', plan: PLANO },
    showFreightPlanToClient: true,
  };
}

function paginas(items: ProposalItem[]) {
  const { container } = render(<PropostaComercialTailwind data={proposta(items)} />);
  return Array.from(container.querySelectorAll('.proposal-page')).map((p) => p.textContent ?? '');
}

describe('PropostaComercialTailwind — um produto e volumes visíveis', () => {
  it('não gera página sem produto e sem totais', () => {
    const textos = paginas([ITEM_RICO]);

    expect(textos.length).toBeLessThanOrEqual(2);
    for (const texto of textos) {
      expect(texto.includes('Caderneta executiva') || texto.includes('Condições Comerciais')).toBe(
        true,
      );
    }
    expect(textos.filter((t) => t.includes('Volumes estimados'))).toHaveLength(1);
    expect(textos[textos.length - 1]).toContain('Volumes estimados');
  });
});
