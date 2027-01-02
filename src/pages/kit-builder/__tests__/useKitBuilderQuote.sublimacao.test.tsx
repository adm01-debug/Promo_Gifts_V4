/** E575 — salvar o kit e levar o kit ao orçamento: sublimação só em peça branca. */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import type { KitItem, KitState } from '@/lib/kit-builder';
import { buildKitPersistencePayload } from '@/lib/kit-builder/persistence';
import { MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA as AVISO } from '@/lib/personalization/sublimacao-so-branca';
import { useKitBuilderQuote } from '../useKitBuilderQuote';

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'seller-1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('@/hooks/kit-builder/useKitPriceValidation', () => ({
  validateKitPricesForQuote: () => Promise.resolve({ status: 'unchanged' }),
}));
vi.mock('@/hooks/kit-builder/useKitMinQuantityValidation', () => ({
  validateKitMinQuantityForQuote: () => Promise.resolve({ status: 'ok' }),
}));
vi.mock('@/hooks/kit-builder/useKitStockValidation', () => ({
  validateKitStockForQuote: () => Promise.resolve({ status: 'available', alerts: [] }),
}));
vi.mock('@/hooks/kit-builder/useKitFitsValidation', () => ({
  validateKitFitsForQuote: () => Promise.resolve({ status: 'ok' }),
}));

const kit = (cor: string): KitState =>
  ({
    name: 'Kit Teste',
    box: { id: 'box-1', name: 'Caixa', sku: 'CX', imageUrl: null, price: 4 },
    items: [
      {
        id: 'a',
        name: 'Caneca',
        sku: 'A',
        imageUrl: null,
        price: 10,
        quantity: 1,
        selectedColor: { name: cor },
      } as unknown as KitItem,
    ],
    personalization: {
      box: { enabled: false },
      items: {
        a: {
          enabled: true,
          estimatedPrice: 2,
          techniqueId: 't-sub',
          techniqueName: 'Sublimação Caneca',
        },
      },
    },
    isValid: true,
  }) as unknown as KitState;

async function levarAoOrcamento(cor: string) {
  const { result } = renderHook(() => useKitBuilderQuote());
  await act(async () => {
    await result.current.handleAddToQuote(kit(cor), 1, {});
  });
}

describe('E575 — kit salvo e kit levado ao orçamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.mocked(supabase.rpc).mockResolvedValue({ data: { id: 'q1' }, error: null } as never);
  });

  it('peça colorida: não salva o kit nem cria o orçamento', async () => {
    expect(() => buildKitPersistencePayload('seller-1', kit('Azul'), 1)).toThrow(AVISO);
    await levarAoOrcamento('Azul');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('peça branca: salva o kit e cria o orçamento com a gravação', async () => {
    expect(() => buildKitPersistencePayload('seller-1', kit('Branco'), 1)).not.toThrow();
    await levarAoOrcamento('Branco');
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });
});
