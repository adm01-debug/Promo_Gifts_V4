import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculateQuoteTotals } from '@/hooks/quotes/quoteHelpers';
import type { Quote, QuoteItem } from '@/hooks/quotes/quoteTypes';

/**
 * Tela x banco. Os valores de `banco` foram obtidos rodando, em Postgres descartável, o
 * gatilho `fn_quotes_recalc_subtotal_from_items` da migration citada abaixo.
 * Com acréscimo de negociação o banco arredonda a soma e a tela arredonda cada linha:
 * esses casos ficam registrados com os dois números até o gatilho ser corrigido.
 */
const MIGRATION = 'supabase/migrations/20260617215943_fix_recalc_freight_only_fob_pre.sql';

interface Totais {
  subtotal: number;
  total: number;
}
interface Caso {
  nome: string;
  quote: Partial<Quote>;
  /** [quantidade, preço unitário, custo de gravação da linha] */
  itens: [number, number, number][];
  banco: Totais;
  tela?: Totais;
}

const casos: Caso[] = [
  { nome: 'sem desconto', quote: {}, itens: [[10, 12.5, 0]], banco: { subtotal: 125, total: 125 } },
  {
    nome: 'gravação e desconto percentual',
    quote: { discount_percent: 7.5 },
    itens: [
      [33, 3.33, 45.9],
      [7, 1.01, 0],
    ],
    banco: { subtotal: 162.86, total: 150.65 },
  },
  {
    nome: 'desconto em reais e frete FOB pré-negociado',
    quote: { discount_amount: 15, shipping_type: 'fob_pre', shipping_cost: 48.35 },
    itens: [[100, 2.47, 120]],
    banco: { subtotal: 367, total: 400.35 },
  },
  {
    nome: 'frete CIF não soma',
    quote: { shipping_type: 'cif', shipping_cost: 99 },
    itens: [[3, 19.99, 0]],
    banco: { subtotal: 59.97, total: 59.97 },
  },
  {
    nome: 'acréscimo sem resto de centavo',
    quote: { negotiation_markup_percent: 10 },
    itens: [[10, 10, 50]],
    banco: { subtotal: 165, total: 165 },
  },
  {
    nome: 'acréscimo com resto de centavo (ACH-091)',
    quote: { negotiation_markup_percent: 13 },
    itens: [[7, 1.01, 0]],
    banco: { subtotal: 7.99, total: 7.99 },
    tela: { subtotal: 7.98, total: 7.98 },
  },
  {
    nome: 'acréscimo, desconto e frete',
    quote: {
      negotiation_markup_percent: 13,
      discount_percent: 5,
      shipping_type: 'fob_pre',
      shipping_cost: 30,
    },
    itens: [
      [250, 1.01, 80.33],
      [3, 0.99, 0],
    ],
    banco: { subtotal: 379.45, total: 390.48 },
    tela: { subtotal: 379.13, total: 390.17 },
  },
];

const toItems = (linhas: Caso['itens']): QuoteItem[] =>
  linhas.map(([quantity, unit_price, gravacao], index) => ({
    product_id: `p-${index}`,
    product_name: `Produto ${index}`,
    quantity,
    unit_price,
    personalizations: gravacao ? [{ technique_id: 't', total_cost: gravacao }] : [],
  }));

describe('total do orçamento: tela x gatilho do banco', () => {
  it.each(casos)('$nome', ({ quote, itens, banco, tela }) => {
    const { subtotal, total } = calculateQuoteTotals(quote, toItems(itens));
    expect({ subtotal, total }).toEqual(tela ?? banco);
  });

  it('o gatilho medido continua o mesmo (se mudar, refazer a tabela)', () => {
    const sql = readFileSync(resolve(process.cwd(), MIGRATION), 'utf8');
    expect(sql).toContain('SUM(quantity * unit_price + COALESCE(personalization_cost, 0))');
    expect(sql).toContain('ROUND(_real_subtotal * (1 + _markup / 100.0), 2)');
  });
});
