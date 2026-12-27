import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { KitBox, KitItem, KitState } from '@/lib/kit-builder';
import { useKitBuilderQuote } from '../useKitBuilderQuote';

vi.mock('@/lib/kit-builder/quantity-discount-api', () => ({
  fetchKitDiscountSettings: vi.fn(() => Promise.resolve({ tiers: [], updatedAt: null })),
  fetchKitDiscountCap: vi.fn(),
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'seller-1' } }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn(), from: vi.fn() },
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
vi.mock('@/hooks/kit-builder/useKitPriceValidation', () => ({
  validateKitPricesForQuote: vi.fn(() => Promise.resolve({ status: 'unchanged' })),
}));
vi.mock('@/hooks/kit-builder/useKitMinQuantityValidation', () => ({
  validateKitMinQuantityForQuote: vi.fn(() => Promise.resolve({ status: 'ok' })),
}));
vi.mock('@/hooks/kit-builder/useKitStockValidation', () => ({
  validateKitStockForQuote: vi.fn(() => Promise.resolve({ status: 'available', alerts: [] })),
}));
vi.mock('@/hooks/kit-builder/useKitFitsValidation', () => ({
  validateKitFitsForQuote: vi.fn(() => Promise.resolve({ status: 'ok' })),
}));

/** round(numeric * 100) sobre o texto exato que o JSON leva ao banco. */
function pgCents(value: unknown): bigint {
  const text = JSON.stringify(value ?? 0);
  const negative = text.startsWith('-');
  const [int, frac = ''] = text.replace('-', '').split('.');
  const scaled = BigInt(int + frac.padEnd(3, '0').slice(0, 3));
  const cents = scaled / 10n + (scaled % 10n >= 5n ? 1n : 0n);
  return negative ? -cents : cents;
}

/** Reprodução de fn_kit_quote_assert_server_price com o preço de catálogo = unit_price. */
function serverAssert(quote: Record<string, unknown>, items: Array<Record<string, unknown>>) {
  let lines = 0n;
  for (const item of items) {
    const unit = String(item.unit_price);
    const [int, frac = ''] = unit.split('.');
    const exact = BigInt(int + frac) * BigInt(item.quantity as number);
    const lineCents = pgCents(Number(frac ? `${exact}e-${frac.length}` : `${exact}`));
    if (pgCents(item.subtotal) !== lineCents) return { ok: false, reason: 'subtotal' };
    lines += lineCents + pgCents(item.personalization_cost);
  }
  return { ok: pgCents(quote.total) === lines, server: lines };
}

const box = {
  id: 'box-1',
  name: 'Caixa',
  sku: 'CX',
  imageUrl: null,
  price: 4.35,
} as unknown as KitBox;

const items = [
  { id: 'a', name: 'Caneta', sku: 'A', imageUrl: null, price: 1.15, quantity: 3 },
  { id: 'b', name: 'Bloco', sku: 'B', imageUrl: null, price: 0.1, quantity: 7 },
] as unknown as KitItem[];

function kitState(): KitState {
  return {
    name: 'Kit Centavos',
    box,
    items,
    personalization: {
      box: { enabled: true, estimatedPrice: 0.335 },
      items: {
        a: { enabled: true, estimatedPrice: 0.335 },
        b: { enabled: true, estimatedPrice: 0.335 },
      },
    },
    isValid: true,
  } as unknown as KitState;
}

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.sessionStorage?.clear();
  vi.mocked(supabase.rpc).mockResolvedValue({ data: { id: 'quote-1' }, error: null } as never);
});

describe('useKitBuilderQuote — centavos por linha (P0 #50)', () => {
  it('envia subtotais e personalização em centavos e o total bate com o servidor', async () => {
    const { result } = renderHook(() => useKitBuilderQuote());

    await act(async () => {
      await result.current.handleAddToQuote(kitState(), 1, {});
    });

    expect(toast.error).not.toHaveBeenCalled();
    const args = vi.mocked(supabase.rpc).mock.calls[0][1] as {
      _quote: Record<string, unknown>;
      _items: Array<Record<string, unknown>>;
    };
    expect(args._items.map((i) => i.subtotal)).toEqual([4.35, 3.45, 0.7]);
    expect(args._items.map((i) => i.personalization_cost)).toEqual([0.34, 1.01, 2.35]);
    expect(serverAssert(args._quote, args._items)).toEqual({ ok: true, server: 1220n });
    expect(args._quote.total).toBe(12.2);
  });
});

describe('useKitBuilderQuote — mockup no orçamento', () => {
  it('grava o caminho do arquivo, não a URL assinada que vence', async () => {
    const state = kitState();
    state.personalization.box.artworkUrl = 'seller-1/logo.png';
    state.personalization.box.generatedMockupUrl =
      'https://x.supabase.co/storage/v1/object/sign/mockup-assets/seller-1/mockups/a.png?token=t';
    const { result } = renderHook(() => useKitBuilderQuote());

    await act(async () => {
      await result.current.handleAddToQuote(state, 1, {});
    });

    const args = vi.mocked(supabase.rpc).mock.calls[0]?.[1] as {
      _items: Array<Record<string, unknown>>;
    };
    expect(args._items[0]?.artwork_urls).toEqual(['seller-1/logo.png', 'seller-1/mockups/a.png']);
  });
});
