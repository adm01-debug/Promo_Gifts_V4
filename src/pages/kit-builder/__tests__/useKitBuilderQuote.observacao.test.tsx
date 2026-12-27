import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { useKitBuilderQuote } from '../useKitBuilderQuote';
import type { KitItem, KitState } from '@/lib/kit-builder';

const m = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock('@/lib/kit-builder/quantity-discount-api', () => ({
  fetchKitDiscountSettings: vi.fn(() => Promise.resolve({ tiers: [], updatedAt: null })),
  fetchKitDiscountCap: vi.fn(),
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'seller-1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: m.rpc, from: () => ({ insert: m.insert }) },
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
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

const item: KitItem = {
  id: 'item-1',
  name: 'Caneta',
  sku: 'SKU-1',
  imageUrl: null,
  price: 10,
  quantity: 1,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
};
const kit = (notes?: string): KitState => ({
  name: 'Kit Natal',
  kitType: 'simples',
  box: null,
  items: [item],
  personalization: { box: { enabled: false }, items: {} },
  notes,
  totalItemsVolume: 1,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 10,
  personalizationPrice: 0,
  totalPrice: 10,
  isValid: true,
  validationErrors: [],
});

const create = async (state: KitState, client = {}) => {
  const { result } = renderHook(() => useKitBuilderQuote());
  await act(async () => {
    await result.current.handleAddToQuote(state, 1, client);
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.sessionStorage?.clear();
  m.rpc.mockResolvedValue({ data: { id: 'quote-1' }, error: null });
  m.insert.mockResolvedValue({ error: null });
});

describe('observação interna do kit', () => {
  it('não entra no texto da proposta e vira comentário só da equipe', async () => {
    await create(kit('cliente chora preço'));
    const quote = m.rpc.mock.calls[0]?.[1]._quote;
    expect(JSON.stringify(quote)).not.toContain('chora');
    expect(quote.notes).toBe('Kit: Kit Natal');
    expect(m.insert).toHaveBeenCalledWith({
      quote_id: 'quote-1',
      user_id: 'seller-1',
      content: 'Observação interna do kit: cliente chora preço',
    });
  });

  it('avisa quando o comentário não pôde ser gravado, sem perder o orçamento', async () => {
    m.insert.mockResolvedValue({ error: { message: 'negado' } });
    await create(kit('recado'), { client_name: 'Ana' });
    expect(toast.success).toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(
      'O orçamento foi criado, mas a observação interna não foi copiada para os comentários. Ela continua salva no kit.',
    );
  });

  it('empresa vinculada pelo cadastro não dispara o aviso de cliente ausente', async () => {
    await create(kit(), { client_id: 'c1', client_company: 'ACME' });
    expect(toast.warning).not.toHaveBeenCalled();
    expect(m.insert).not.toHaveBeenCalled();
  });
});

describe('cópia da observação que falha', () => {
  it('não vira erro de criação do orçamento', async () => {
    m.insert.mockRejectedValue(new Error('rede'));
    await create(kit('recado'), { client_name: 'Ana' });
    expect(toast.success).toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
