/**
 * Testes — useKitBuilderQuote
 *
 * Garante que o hook envia `seller_id = user.id` à RPC atômica de orçamento
 * quando o usuário cria um orçamento a partir do Kit Builder. Também verifica
 * que sem usuário autenticado nenhuma mutação é disparada.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createSupabaseMock } from '../../helpers/supabase-mock';
import type { KitState } from '@/lib/kit-builder/types';
import { dbInvoke } from '@/lib/db/postgrest';

const { validateKitStockForQuote, validateKitFitsForQuote, pricingFlags } = vi.hoisted(() => ({
  validateKitStockForQuote: vi.fn().mockResolvedValue({ status: 'available', alerts: [] }),
  validateKitFitsForQuote: vi.fn().mockResolvedValue({ status: 'ok' }),
  pricingFlags: { personalizationPriced: true },
}));

vi.mock('@/hooks/kit-builder/useKitStockValidation', () => ({ validateKitStockForQuote }));
vi.mock('@/hooks/kit-builder/useKitFitsValidation', () => ({ validateKitFitsForQuote }));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: vi.fn() }));

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
// `warning` é obrigatório no mock: o hook avisa quando o orçamento é criado sem
// cliente, e a maioria dos casos deste arquivo não informa cliente. Sem ele o
// `toast.warning` seria undefined e a exceção cairia no catch, mascarando o
// caminho de sucesso (navigate deixaria de ser chamado).
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/lib/kit-builder', () => ({
  getKitItemLineId: (item: { id: string; lineId?: string; selectedVariantId?: string }) =>
    item.lineId || `${item.id}:${item.selectedVariantId || 'base'}`,
  calculateTotalKitPrice: () => ({
    boxPrice: 150,
    itemsPrice: 100,
    personalizationPrice: 0,
    personalizationPriced: pricingFlags.personalizationPriced,
    subtotal: 250,
    total: 250,
    unitPrice: 250,
  }),
}));

const USER_ID = 'vendedor-uuid-7';

const KIT_STATE: KitState = {
  isValid: true,
  kitType: 'premium',
  name: 'Kit teste',
  identity: { color: '#fff', icon: 'star', tag: 'PROMO' },
  box: {
    id: 'box-1',
    name: 'Caixa A',
    sku: 'BOX-A',
    imageUrl: null,
    price: 50,
    internalWidth: 30,
    internalHeight: 20,
    internalDepth: 10,
  } as KitState['box'],
  items: [
    {
      id: 'item-1',
      name: 'Caneta',
      sku: 'PEN',
      imageUrl: null,
      price: 10,
      quantity: 5,
      isOptional: false,
      selectedColor: null,
    } as KitState['items'][number],
  ],
  personalization: { box: { enabled: false }, items: {} } as KitState['personalization'],
  volumeUsagePercent: 80,
} as KitState;

describe('useKitBuilderQuote — payloads', () => {
  let mock: ReturnType<typeof createSupabaseMock>;

  beforeEach(() => {
    vi.resetModules();
    validateKitStockForQuote.mockReset();
    validateKitStockForQuote.mockResolvedValue({ status: 'available', alerts: [] });
    validateKitFitsForQuote.mockReset();
    validateKitFitsForQuote.mockResolvedValue({ status: 'ok' });
    vi.mocked(dbInvoke).mockReset();
    vi.mocked(dbInvoke).mockResolvedValue({
      records: [
        { id: 'box-1', sale_price: 50, active: true },
        { id: 'item-1', sale_price: 10, active: true },
      ],
      count: null,
    });
  });

  afterEach(() => {
    window.sessionStorage.clear();
    vi.doUnmock('@/integrations/supabase/client');
    vi.doUnmock('@/contexts/AuthContext');
    vi.clearAllMocks();
  });

  async function loadHook(opts: {
    user: { id: string } | null;
    selects?: Record<string, unknown[] | unknown>;
  }) {
    mock = createSupabaseMock({
      selects: opts.selects,
      insertReturn: (table, payload) => {
        if (table === 'quotes') return { id: 'new-quote-id', quote_number: 'ORC-001' };
        if (table === 'quote_items') {
          const arr = payload as Array<Record<string, unknown>>;
          return arr.map((p, i) => ({ id: `qi-${i}`, product_id: p.product_id }));
        }
        return { id: `mock-${table}` };
      },
    });
    vi.doMock('@/integrations/supabase/client', () => ({ supabase: mock.client }));
    vi.doMock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: opts.user }) }));
    const mod = await import('@/pages/kit-builder/useKitBuilderQuote');
    return mod.useKitBuilderQuote;
  }

  function mockTransactionalQuoteResponses(...responses: Array<{ data: unknown; error: unknown }>) {
    const rpc = vi.mocked(mock.client.rpc);
    let transactionalCall = 0;
    rpc.mockImplementation(async (fn, args) => {
      mock.calls.rpc.push({ fn, args });
      if (fn === 'create_kit_quote_transactional') {
        return (
          responses[transactionalCall++] ?? {
            data: { id: 'mock-create_kit_quote_transactional-id' },
            error: null,
          }
        );
      }
      if (fn === 'fn_check_item_fits') return { data: [], error: null };
      return { data: { id: `mock-${fn}-id` }, error: null };
    });
    return rpc;
  }

  it('inclui seller_id e chave de idempotência na RPC transacional', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 3, {
        client_id: 'client-uuid-1',
        client_company: 'Empresa Teste',
        client_email: 'contato@empresa.teste',
        client_name: 'Contato Teste',
      });
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    expect(rpc).toBeDefined();
    expect(rpc!.args?._request_id).toEqual(expect.any(String));
    expect(rpc!.args?._quote).toMatchObject({
      seller_id: USER_ID,
      status: 'draft',
      subtotal: 250,
      total: 250,
      client_company: 'Empresa Teste',
      client_email: 'contato@empresa.teste',
      client_name: 'Contato Teste',
      client_id: 'client-uuid-1',
    });
    expect((rpc!.args?._quote as { seller_id: string }).seller_id).toBe(USER_ID);
    expect(validateKitStockForQuote).toHaveBeenCalledWith(KIT_STATE.items, KIT_STATE.box, 3);
  });

  it('anexa a observação do kit ao final das notas do orçamento', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(
        { ...KIT_STATE, notes: '  Entregar até sexta-feira.  ' },
        3,
        {},
      );
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    expect((rpc!.args?._quote as { notes: string }).notes).toBe(
      'Kit: [PROMO] Kit teste — Obs.: Entregar até sexta-feira.',
    );
  });

  it('não anexa observação quando o kit não tem notas', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 3, {});
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    expect((rpc!.args?._quote as { notes: string }).notes).toBe('Kit: [PROMO] Kit teste');
  });

  it('bloqueia o orçamento quando há personalização sem preço (P0 #51)', async () => {
    pricingFlags.personalizationPriced = false;
    try {
      const useHook = await loadHook({ user: { id: USER_ID } });
      const { result } = renderHook(() => useHook());

      await act(async () => {
        await result.current.handleAddToQuote(KIT_STATE, 3, {});
      });

      expect(mock.calls.rpc).toHaveLength(0);
      const { toast } = await import('sonner');
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Há personalização sem preço'),
      );
    } finally {
      pricingFlags.personalizationPriced = true;
    }
  });

  it('faz fail-closed quando a leitura final de estoque é inconclusiva', async () => {
    validateKitStockForQuote.mockResolvedValueOnce({ status: 'unknown', alerts: [] });
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });

    expect(mock.calls.rpc).toHaveLength(0);
  });

  it('não cria orçamento quando o preço mudou desde a montagem do kit', async () => {
    vi.mocked(dbInvoke).mockResolvedValueOnce({
      records: [
        { id: 'box-1', sale_price: 50, active: true },
        { id: 'item-1', sale_price: 11, active: true },
      ],
      count: null,
    });
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 3);
    });

    expect(mock.calls.rpc.filter((call) => call.fn === 'create_kit_quote_transactional')).toHaveLength(0);
    expect(validateKitStockForQuote).not.toHaveBeenCalled();
  });

  it('não cria orçamento quando o preço vigente não pode ser confirmado', async () => {
    vi.mocked(dbInvoke).mockRejectedValueOnce(new Error('PostgREST indisponível'));
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 3);
    });

    expect(mock.calls.rpc.filter((call) => call.fn === 'create_kit_quote_transactional')).toHaveLength(0);
    expect(validateKitStockForQuote).not.toHaveBeenCalled();
  });

  it('não cria orçamento quando o estoque mudou depois da renderização', async () => {
    validateKitStockForQuote.mockResolvedValueOnce({
      status: 'unavailable',
      alerts: [{ itemId: 'item-1' }],
    });
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });

    expect(mock.calls.rpc).toHaveLength(0);
  });

  it('não dispara mutações quando usuário não está autenticado', async () => {
    const useHook = await loadHook({ user: null });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 1);
    });

    expect(mock.calls.insert).toHaveLength(0);
    expect(mock.calls.update).toHaveLength(0);
    expect(mock.calls.delete).toHaveLength(0);
    expect(mock.calls.rpc).toHaveLength(0);
  });

  it('envia itens e personalizações para a mesma RPC transacional', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    expect(rpc).toBeDefined();
    const arr = rpc!.args!._items as Array<Record<string, unknown>>;
    expect(arr).toHaveLength(2); // caixa + item
    for (const it of arr) {
      // A RPC injeta quote_id dentro da transação; o cliente não pode criar
      // linhas de um orçamento parcialmente persistido.
      expect(it).not.toHaveProperty('quote_id');
      expect(it).not.toHaveProperty('seller_id');
      expect(it).toHaveProperty('personalizations');
    }
  });

  it('registra a identidade do rascunho de origem no orçamento', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2, {}, 'kit-source-1');
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    expect(rpc?.args?._quote).toEqual(
      expect.objectContaining({
        tags: expect.objectContaining({ source_custom_kit_id: 'kit-source-1' }),
      }),
    );
  });

  it('preserva a arte aprovada para a linha do item no payload transacional', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());
    const kitWithArtwork = {
      ...KIT_STATE,
      personalization: {
        box: { enabled: false },
        items: {
          'item-1:base': {
            enabled: true,
            techniqueId: 'laser',
            techniqueName: 'Laser',
            estimatedPrice: 2.5,
            artworkUrl: 'https://example.test/personalization-images/kit-maker/artwork/logo.png',
            generatedMockupUrl: 'https://example.test/generated-mockups/kit-maker/mockup.png',
            artworkColors: ['#112233', '#abcdef'],
          },
        },
      },
    } as KitState;

    await act(async () => {
      await result.current.handleAddToQuote(kitWithArtwork, 2);
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    const item = (rpc!.args!._items as Array<Record<string, unknown>>)[1];
    expect(item.personalizations).toEqual([
      expect.objectContaining({
        artwork_url: 'https://example.test/personalization-images/kit-maker/artwork/logo.png',
        notes: 'Paleta da arte: #112233, #abcdef',
      }),
    ]);
    expect(item.artwork_urls).toEqual([
      'https://example.test/personalization-images/kit-maker/artwork/logo.png',
      'https://example.test/generated-mockups/kit-maker/mockup.png',
    ]);
  });

  it('preserva arte e mockup gerado da personalização da caixa', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());
    const state = {
      ...KIT_STATE,
      personalization: {
        box: {
          enabled: true,
          techniqueId: 'laser',
          positionCode: 'front',
          estimatedPrice: 2,
          pricedQuantity: 2,
          totalPrice: 10,
          artworkUrl: 'https://cdn.test/box-art.png',
          generatedMockupUrl: 'https://cdn.test/box-mockup.png',
        },
        items: {},
      },
    } as KitState;

    await act(async () => {
      await result.current.handleAddToQuote(state, 2);
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    const boxLine = (rpc!.args!._items as Array<Record<string, unknown>>)[0];
    expect(boxLine.artwork_urls).toEqual([
      'https://cdn.test/box-art.png',
      'https://cdn.test/box-mockup.png',
    ]);
  });

  it('preserva setup e cobrança mínima retornados pelo cálculo de personalização', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const { result } = renderHook(() => useHook());
    const pricedKit = {
      ...KIT_STATE,
      personalization: {
        box: { enabled: false },
        items: {
          'item-1:base': {
            enabled: true,
            techniqueId: 'laser',
            techniqueName: 'Laser',
            positionCode: 'front',
            estimatedPrice: 2.5,
            pricedQuantity: 10,
            setupCost: 25,
            totalPrice: 25,
          },
        },
      },
    } as KitState;

    await act(async () => {
      await result.current.handleAddToQuote(pricedKit, 2);
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    const item = (rpc!.args!._items as Array<Record<string, unknown>>)[1];
    expect(item.personalization_cost).toBe(25);
    expect(item.personalizations).toEqual([
      expect.objectContaining({ setup_cost: 25, total_cost: 25, unit_cost: 2.5 }),
    ]);
  });

  it('reutiliza a mesma operação, mas revalida estoque sem confirmação do ledger', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const rpc = mockTransactionalQuoteResponses(
      { data: null, error: { message: 'Resposta perdida após commit' } },
      { data: { id: 'quote-retomado', quote_number: 'ORC-002' }, error: null },
    );

    const { result } = renderHook(() => useHook());
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });

    const calls = rpc.mock.calls
      .filter(([fn]) => fn === 'create_kit_quote_transactional')
      .map(([fn, args]) => ({ fn, args }));
    expect(calls).toHaveLength(2);
    expect(calls[1].args?._request_id).toBe(calls[0].args?._request_id);
    expect(calls[1].args?._items).toEqual(calls[0].args?._items);
    expect(validateKitStockForQuote).toHaveBeenCalledTimes(2);
    expect(dbInvoke).toHaveBeenCalledTimes(2);
  });

  it('não revalida preço nem estoque quando o ledger confirma o retry', async () => {
    const useHook = await loadHook({
      user: { id: USER_ID },
      selects: { kit_quote_requests: { quote_id: 'quote-confirmado' } },
    });
    const rpc = mockTransactionalQuoteResponses(
      { data: null, error: { message: 'Resposta perdida após commit' } },
      { data: { id: 'quote-confirmado' }, error: null },
    );

    const { result } = renderHook(() => useHook());
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });

    expect(dbInvoke).toHaveBeenCalledTimes(1);
    expect(validateKitStockForQuote).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls.filter(([fn]) => fn === 'create_kit_quote_transactional')).toHaveLength(2);
  });

  it('não duplica a operação quando o autosave cria o kit entre timeout e retry', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const rpc = mockTransactionalQuoteResponses(
      { data: null, error: { message: 'Resposta perdida após commit' } },
      { data: { id: 'quote-retomado' }, error: null },
    );
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2, {}, 'kit-criado-pelo-autosave');
    });

    const calls = rpc.mock.calls.filter(([fn]) => fn === 'create_kit_quote_transactional');
    expect(calls).toHaveLength(2);
    expect(calls[1][1]?._request_id).toBe(calls[0][1]?._request_id);
    expect(calls[1][1]?._items).toEqual(calls[0][1]?._items);
    expect(calls[1][1]?._quote).toEqual(calls[0][1]?._quote);
  });

  it('não grava nome, e-mail ou payload do orçamento no recibo de retry', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    mockTransactionalQuoteResponses({
      data: null,
      error: { message: 'Resposta perdida após commit' },
    });
    const { result } = renderHook(() => useHook());
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2, {
        client_name: 'Nome Sensivel',
        client_email: 'segredo@empresa.test',
      });
    });

    const receipts = Object.keys(window.sessionStorage).map((key) => [
      key,
      window.sessionStorage.getItem(key),
    ]);
    expect(receipts).toHaveLength(1);
    expect(JSON.stringify(receipts)).not.toContain('Nome Sensivel');
    expect(JSON.stringify(receipts)).not.toContain('segredo@empresa.test');
    expect(JSON.stringify(receipts)).not.toContain('Kit teste');
    expect(JSON.stringify(receipts)).not.toContain('client_email');
  });

  it('não reutiliza a operação de outro kit salvo com composição igual', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const rpc = mockTransactionalQuoteResponses(
      { data: null, error: { message: 'Timeout' } },
      { data: { id: 'quote-B' }, error: null },
    );
    const { result } = renderHook(() => useHook());
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2, {}, 'kit-A');
    });
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2, {}, 'kit-B');
    });
    const calls = rpc.mock.calls.filter(([fn]) => fn === 'create_kit_quote_transactional');
    expect(calls[1][1]?._request_id).not.toBe(calls[0][1]?._request_id);
    expect((calls[1][1]?._quote as { tags: { source_custom_kit_id: string } }).tags.source_custom_kit_id)
      .toBe('kit-B');
  });

  it('pula a revalidação apenas quando o ledger confirma o commit perdido', async () => {
    const useHook = await loadHook({
      user: { id: USER_ID },
      selects: { kit_quote_requests: { quote_id: 'quote-retomado' } },
    });
    const rpc = mockTransactionalQuoteResponses(
      { data: null, error: { message: 'Resposta perdida após commit' } },
      { data: { id: 'quote-retomado', quote_number: 'ORC-002' }, error: null },
    );

    const { result } = renderHook(() => useHook());
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });
    await act(async () => {
      await result.current.handleAddToQuote(KIT_STATE, 2);
    });

    expect(validateKitStockForQuote).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls.filter(([fn]) => fn === 'create_kit_quote_transactional')).toHaveLength(2);
  });

  it('preserva tamanho e identidade de variante no payload de linha', async () => {
    const useHook = await loadHook({ user: { id: USER_ID } });
    const state = {
      ...KIT_STATE,
      items: [
        {
          ...KIT_STATE.items[0],
          selectedVariantId: 'variant-black-g',
          selectedSize: 'G',
        },
      ],
    } as KitState;
    const { result } = renderHook(() => useHook());

    await act(async () => {
      await result.current.handleAddToQuote(state, 1);
    });

    const rpc = mock.calls.rpc.find((call) => call.fn === 'create_kit_quote_transactional');
    const item = (rpc!.args!._items as Array<Record<string, unknown>>)[1];
    expect(item.size_code).toBe('G');
    expect(item.product_variant_id).toBe('variant-black-g');
  });
});
