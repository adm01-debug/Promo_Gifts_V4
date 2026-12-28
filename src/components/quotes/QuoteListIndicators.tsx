/**
 * Indicadores no topo da lista de orçamentos, calculados só com o que o usuário
 * já carrega na lista. Mesmas regras do painel de conversão: aprovado ou virado
 * pedido sobre os respondidos.
 */
import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import type { Quote } from '@/hooks/quotes';
import type { QuoteStatus } from '@/types/quote';

const WON: ReadonlyArray<QuoteStatus> = ['approved', 'converted'];
const OPEN: ReadonlyArray<QuoteStatus> = ['pending', 'pending_approval', 'sent', 'viewed'];

export function summarizeQuotes(quotes: ReadonlyArray<Pick<Quote, 'status' | 'total'>>) {
  let won = 0;
  let lost = 0;
  let openValue = 0;
  let totalValue = 0;
  for (const quote of quotes) {
    const total = quote.total || 0;
    totalValue += total;
    if (WON.includes(quote.status)) won += 1;
    if (quote.status === 'rejected') lost += 1;
    if (OPEN.includes(quote.status)) openValue += total;
  }
  const answered = won + lost;
  return {
    conversionRate: answered > 0 ? (won / answered) * 100 : null,
    openValue,
    averageValue: quotes.length > 0 ? totalValue / quotes.length : null,
  };
}

export function QuoteListIndicators({ quotes }: { quotes: ReadonlyArray<Quote> }) {
  const summary = useMemo(() => summarizeQuotes(quotes), [quotes]);
  const cards = [
    {
      label: 'Conversão',
      value: summary.conversionRate === null ? '—' : `${Math.round(summary.conversionRate)}%`,
      hint: 'Aprovados sobre os que o cliente respondeu',
    },
    {
      label: 'Valor em aberto',
      value: formatCurrency(summary.openValue),
      hint: 'Pendentes, em aprovação, enviados e vistos',
    },
    {
      label: 'Valor médio',
      value: summary.averageValue === null ? '—' : formatCurrency(summary.averageValue),
      hint: 'Média por orçamento da lista',
    },
  ];

  return (
    <dl className="grid gap-2 sm:grid-cols-3" data-testid="quotes-indicators">
      {cards.map((card) => (
        <Card key={card.label} className="px-4 py-2.5" title={card.hint}>
          <dt className="text-xs text-muted-foreground">{card.label}</dt>
          <dd className="text-lg font-semibold tabular-nums text-foreground">{card.value}</dd>
        </Card>
      ))}
    </dl>
  );
}
