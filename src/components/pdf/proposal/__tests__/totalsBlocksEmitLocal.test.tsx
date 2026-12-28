/**
 * Totais da proposta: o PDF interno (TotalsSection) e a proposta exportada
 * (ProposalTotals) têm de mostrar os mesmos valores. Também emite os dois
 * blocos em <tmpdir>/pdf-diff para o diff pixel a pixel.
 *
 * Rodar com: bunx vitest run totalsBlocksEmitLocal
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { TotalsSection } from '../../ProposalSections';
import { ProposalTotals } from '../ProposalTotals';
import { PROPOSAL_10015_26 } from './fixtures/proposal-10015-26';
import type { ProposalTemplateData } from '../../ProposalHtmlTemplate';

const OUT = join(tmpdir(), 'pdf-diff');

function wrap(title: string, body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800&family=Roboto:wght@400;500;700&display=swap" rel="stylesheet"/>
<style>body{margin:0;padding:24px;background:#fff;font-family:'Roboto',sans-serif;width:794px}</style>
<title>${title}</title></head><body><div id="block">${body}</div></body></html>`;
}

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const visibleText = (markup: string) =>
  new DOMParser().parseFromString(markup, 'text/html').body.textContent;

function bothBlocks(data: ProposalTemplateData) {
  return {
    internal: renderToStaticMarkup(<TotalsSection data={data} />),
    exported: renderToStaticMarkup(<ProposalTotals data={data} />),
  };
}

describe('blocos de totais da proposta', () => {
  it('mostram subtotal, economia, frete e total iguais nos dois PDFs', () => {
    const { internal, exported } = bothBlocks(PROPOSAL_10015_26);
    const expected =
      `Subtotal:${brl(14710)}Você economiza− ${brl(210)}` +
      `Frete:CIF — Frete grátis (Cortesia)Total:${brl(14500)}`;
    expect(visibleText(internal)).toBe(expected);
    expect(visibleText(exported)).toBe(expected);

    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/totals-internal.html`, wrap('internal', internal), 'utf8');
    writeFileSync(`${OUT}/totals-exported.html`, wrap('exported', exported), 'utf8');
  });

  it('sem desconto e com frete pré-negociado, cobra o frete e não anuncia economia', () => {
    const data: ProposalTemplateData = {
      ...PROPOSAL_10015_26,
      discount: undefined,
      shippingType: 'fob_pre',
      shippingCost: 90.5,
      total: 14800.5,
    };
    const expected =
      `Subtotal:${brl(14710)}` +
      `Frete:FOB — Valor pré-negociado (${brl(90.5)})Total:${brl(14800.5)}`;
    const { internal, exported } = bothBlocks(data);
    expect(visibleText(internal)).toBe(expected);
    expect(visibleText(exported)).toBe(expected);
  });
});
