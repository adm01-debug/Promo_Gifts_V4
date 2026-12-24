/**
 * DD-133 (decisão do dono, 08/12/2026): o rodapé da proposta mostra a empresa que vai
 * faturar, escolhida no orçamento. Sem empresa escolhida: sem CNPJ e sem razão social.
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProposalFooter } from '../ProposalFooter';
import { FooterSection } from '../../ProposalSections';
import { PROPOSAL_10015_26 } from './fixtures/proposal-10015-26';
import type { ProposalTemplateData } from '../../ProposalHtmlTemplate';

// Dados de teste (não são empresas reais da Promo).
const ISSUER = { legalName: 'Empresa Teste Ltda', cnpj: '12345678000195' };
const CNPJ_MASKED = '12.345.678/0001-95';

const withIssuer: ProposalTemplateData = { ...PROPOSAL_10015_26, issuer: ISSUER };
const withoutIssuer: ProposalTemplateData = { ...PROPOSAL_10015_26, issuer: null };

describe('rodapé da proposta — empresa emissora (DD-133)', () => {
  it('ProposalFooter com empresa escolhida: mostra razão social e CNPJ', () => {
    const html = renderToStaticMarkup(
      <ProposalFooter data={withIssuer} pageNumber={1} totalPages={2} />,
    );
    expect(html).toContain('Empresa Teste Ltda');
    expect(html).toContain(`CNPJ ${CNPJ_MASKED}`);
  });

  it('ProposalFooter sem empresa escolhida: nenhum CNPJ nem razão social', () => {
    for (const data of [withoutIssuer, { ...PROPOSAL_10015_26 }]) {
      const html = renderToStaticMarkup(
        <ProposalFooter data={data} pageNumber={1} totalPages={2} />,
      );
      expect(html).not.toContain('proposal-issuer-footer');
      expect(html).not.toMatch(/CNPJ/);
      expect(html).not.toMatch(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
    }
  });

  it('FooterSection (versão de impressão) com empresa: mostra; sem empresa: não mostra', () => {
    const on = renderToStaticMarkup(<FooterSection data={withIssuer} />);
    expect(on).toContain('Empresa Teste Ltda');
    expect(on).toContain(`CNPJ ${CNPJ_MASKED}`);

    const off = renderToStaticMarkup(<FooterSection data={withoutIssuer} />);
    expect(off).not.toContain('proposal-issuer-footer');
    expect(off).not.toMatch(/CNPJ/);
  });
});
