/**
 * O prazo de producao (`quotes.estimated_delivery_days`) tem que sobreviver aos
 * dois caminhos de entrada do construtor: orcamento existente (applyLoadedQuote)
 * e rascunho do localStorage (applyRestoredDraft).
 */
import { describe, expect, it } from 'vitest';
import { applyLoadedQuote } from '@/hooks/quotes/useQuoteBuilderState.helpers';
import { applyRestoredDraft } from '@/lib/quotes/applyRestoredDraft';
import type { Quote } from '@/types/quote';
import type { QuoteItem } from '@/hooks/quotes';

function recorder() {
  const calls: string[] = [];
  const proxy = new Proxy({} as Record<string, unknown>, {
    get:
      (_target, prop: string) =>
      (...args: unknown[]) => {
        calls.push(`${prop}:${JSON.stringify(args)}`);
      },
  });
  return { calls, setters: proxy };
}

describe('prazo de producao do orcamento', () => {
  it('carrega estimated_delivery_days do orcamento salvo', () => {
    const { calls, setters } = recorder();
    applyLoadedQuote(
      {
        estimated_delivery_days: 14,
        items: [],
        updated_at: null,
        version: null,
      } as unknown as Quote,
      setters as never,
    );
    expect(calls).toContain('setEstimatedDeliveryDays:[14]');
  });

  it('nao sobrescreve o prazo quando o orcamento nao tem valor', () => {
    const { calls, setters } = recorder();
    applyLoadedQuote(
      {
        estimated_delivery_days: null,
        items: [],
        updated_at: null,
        version: null,
      } as unknown as Quote,
      setters as never,
    );
    expect(calls.some((c) => c.startsWith('setEstimatedDeliveryDays'))).toBe(false);
  });

  it('restaura o prazo do rascunho', () => {
    const { calls, setters } = recorder();
    applyRestoredDraft({ estimatedDeliveryDays: 9, items: [] as QuoteItem[] }, setters as never);
    expect(calls).toContain('setEstimatedDeliveryDays:[9]');
  });

  it('rascunho antigo sem o campo nao mexe no prazo', () => {
    const { calls, setters } = recorder();
    applyRestoredDraft({ items: [] as QuoteItem[] }, setters as never);
    expect(calls.some((c) => c.startsWith('setEstimatedDeliveryDays'))).toBe(false);
  });
});
