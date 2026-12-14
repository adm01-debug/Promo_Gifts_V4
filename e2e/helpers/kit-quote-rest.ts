/**
 * Leitura do orçamento criado pelo Kit Maker via PostgREST, usando a sessão do
 * próprio vendedor (RLS) — sem service_role no E2E.
 *
 * Vive aqui porque os dois percursos do Kit Maker (itens primeiro e caixa
 * primeiro) validam o mesmo ledger/linhas/total.
 */
import type { Page } from '@playwright/test';

import { expect } from '../fixtures/test-base';

/** "R$ 1.234,56" → 1234.56 */
export function parseBRL(raw: string): number {
  const m = raw.match(/-?[\d.]+,\d{2}/);
  if (!m) return Number.NaN;
  return Number(m[0].replace(/\./g, '').replace(',', '.'));
}

/** Chave pública do Supabase para a leitura via PostgREST do próprio spec. */
export function supabaseAnonKey(): string {
  return (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  );
}

/** SELECT via PostgREST com o JWT da sessão do app (RLS do próprio vendedor). */
export async function restSelect<T>(
  page: Page,
  baseUrl: string,
  pathAndQuery: string,
): Promise<T> {
  const result = await page.evaluate(
    async ({ url, anonKey, path }) => {
      let jwt = '';
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)!;
        if (!k.startsWith('sb-') || !k.endsWith('-auth-token')) continue;
        try {
          jwt = JSON.parse(localStorage.getItem(k) ?? '{}')?.access_token ?? '';
        } catch {
          /* noop */
        }
        if (jwt) break;
      }
      if (!jwt) return { ok: false, status: 0, body: 'JWT ausente no localStorage' };
      const res = await fetch(`${url}/rest/v1/${path}`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${jwt}` },
      });
      return { ok: res.ok, status: res.status, body: await res.text() };
    },
    { url: baseUrl.replace(/\/$/, ''), anonKey: supabaseAnonKey(), path: pathAndQuery },
  );
  expect(result.ok, `GET ${pathAndQuery} → ${result.status}: ${result.body}`).toBe(true);
  return JSON.parse(result.body) as T;
}

export interface KitQuoteRequestRow {
  request_id: string;
  user_id: string;
  quote_id: string;
  payload_hash: string;
}

export interface QuoteRow {
  id: string;
  seller_id: string;
  status: string;
  total: number;
  notes: string | null;
  tags: { source?: string; kit_name?: string; kit_quantity?: number } | null;
}

export interface QuoteItemRow {
  product_id: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  personalization_cost: number | null;
  discount_amount: number | null;
  sort_order: number;
  kit_group_id: string | null;
  kit_name: string | null;
}

/** Confere ledger de idempotência, cabeçalho, linhas e fechamento do total. */
export async function assertKitQuotePersisted(
  page: Page,
  supabaseUrl: string,
  quoteId: string,
  kitName: string,
  summaryTotal: number,
  expectedItemCount?: number,
): Promise<void> {
  const ledger = await restSelect<KitQuoteRequestRow[]>(
    page,
    supabaseUrl,
    `kit_quote_requests?quote_id=eq.${quoteId}&select=request_id,user_id,quote_id,payload_hash`,
  );
  expect(ledger, 'exatamente 1 linha no ledger de idempotência').toHaveLength(1);
  expect(ledger[0].payload_hash).toMatch(/^[0-9a-f]{32}$/);

  const quotes = await restSelect<QuoteRow[]>(
    page,
    supabaseUrl,
    `quotes?id=eq.${quoteId}&select=id,seller_id,status,total,notes,tags`,
  );
  expect(quotes).toHaveLength(1);
  const quote = quotes[0];
  expect(quote.seller_id, 'ledger e orçamento pertencem ao mesmo vendedor').toBe(ledger[0].user_id);
  expect(quote.status).toBe('draft');
  expect(quote.tags?.source).toBe('kit-builder');
  expect(quote.tags?.kit_name).toBe(kitName);
  expect(quote.notes ?? '').toContain(kitName);
  expect(Number(quote.total), 'total gravado = total exibido no resumo do kit').toBeCloseTo(
    summaryTotal,
    2,
  );

  await assertKitQuoteItems(
    page,
    supabaseUrl,
    quoteId,
    kitName,
    Number(quote.total),
    expectedItemCount,
  );
}

/** As linhas do orçamento de kit: caixa + itens, todas no mesmo kit_group_id. */
export async function assertKitQuoteItems(
  page: Page,
  supabaseUrl: string,
  quoteId: string,
  kitName: string,
  persistedTotal: number,
  expectedItemCount?: number,
): Promise<void> {
  const items = await restSelect<QuoteItemRow[]>(
    page,
    supabaseUrl,
    `quote_items?quote_id=eq.${quoteId}&select=product_id,quantity,unit_price,subtotal,personalization_cost,discount_amount,sort_order,kit_group_id,kit_name&order=sort_order.asc`,
  );
  if (expectedItemCount === undefined) {
    expect(items.length, 'caixa + ao menos 1 item').toBeGreaterThanOrEqual(2);
  } else {
    expect(items, 'caixa + itens escolhidos').toHaveLength(expectedItemCount);
  }
  const groupIds = new Set(items.map((i) => i.kit_group_id));
  expect(groupIds.size, 'todas as linhas no mesmo kit_group_id').toBe(1);
  expect([...groupIds][0]).toBeTruthy();
  for (const item of items) {
    expect(item.kit_name).toBe(kitName);
    expect(item.product_id).toBeTruthy();
    expect(Number(item.quantity)).toBeGreaterThan(0);
    // Trigger fn_quote_items_calc_subtotal: subtotal já inclui personalização e desconto.
    expect(Number(item.subtotal)).toBeCloseTo(
      Number(item.quantity) * Number(item.unit_price) +
        Number(item.personalization_cost ?? 0) -
        Number(item.discount_amount ?? 0),
      2,
    );
  }
  const itemsTotal = items.reduce((sum, i) => sum + Number(i.subtotal), 0);
  expect(itemsTotal, 'soma das linhas = total do orçamento').toBeCloseTo(persistedTotal, 2);
}