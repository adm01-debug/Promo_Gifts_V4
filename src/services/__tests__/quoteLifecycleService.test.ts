import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import { quoteLifecycleService } from '@/services/quoteLifecycleService';
import { RlsDeniedError } from '@/lib/security/sanitize-error';
import { ChampionsOwnedQuoteActionError } from '@/lib/quotes/champions-ownership';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn(), from: vi.fn() },
}));

const rpc = supabase.rpc as unknown as ReturnType<typeof vi.fn>;
const from = supabase.from as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => vi.clearAllMocks());

describe('quoteLifecycleService.cancelQuote', () => {
  it('chama soft_delete_quote com _quote_id', async () => {
    rpc.mockResolvedValue({ error: null });
    await quoteLifecycleService.cancelQuote('q1');
    expect(rpc).toHaveBeenCalledWith('soft_delete_quote', { _quote_id: 'q1' });
  });

  it('mapeia 42501 para mensagem PT-BR', async () => {
    rpc.mockResolvedValue({ error: { code: '42501', message: 'x' } });
    await expect(quoteLifecycleService.cancelQuote('q1')).rejects.toThrow(/Sem permissão/);
  });

  it('mapeia 23514 (já convertido/cancelado)', async () => {
    rpc.mockResolvedValue({ error: { code: '23514', message: 'status "cancelled"' } });
    await expect(quoteLifecycleService.cancelQuote('q1')).rejects.toThrow(
      /convertido ou cancelado/,
    );
  });
});

// Decisão do dono (13/12/2026): o pedido nasce no Promo Champions. A função
// continua no serviço, mas recusa antes de chamar a RPC convert_quote_to_order.
describe('quoteLifecycleService.convertQuoteToOrder', () => {
  it('recusa com erro claro e não chama a RPC', async () => {
    await expect(
      quoteLifecycleService.convertQuoteToOrder({
        quoteId: 'q1',
        sellerId: 's1',
        organizationId: 'org1',
      }),
    ).rejects.toThrow(/Aprovação e pedido ficam no Promo Champions: converter em pedido/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('o erro é seguro para exibir no toast (RlsDeniedError)', async () => {
    const err = await quoteLifecycleService
      .convertQuoteToOrder({ quoteId: 'q1', sellerId: 's1' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RlsDeniedError);
    expect(err).toBeInstanceOf(ChampionsOwnedQuoteActionError);
  });
});

describe('quoteLifecycleService.fetchOrderByQuote', () => {
  const chain = (result: unknown) => ({
    select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) }),
  });

  it('devolve o pedido ligado ao orçamento', async () => {
    from.mockReturnValue(chain({ data: { id: 'o1', order_number: '1001' }, error: null }));
    expect(await quoteLifecycleService.fetchOrderByQuote('q1')).toEqual({
      id: 'o1',
      order_number: '1001',
    });
    expect(from).toHaveBeenCalledWith('orders');
  });

  it('devolve null quando não há pedido', async () => {
    from.mockReturnValue(chain({ data: null, error: null }));
    expect(await quoteLifecycleService.fetchOrderByQuote('q1')).toBeNull();
  });

  it('propaga erro do banco', async () => {
    from.mockReturnValue(chain({ data: null, error: new Error('db') }));
    await expect(quoteLifecycleService.fetchOrderByQuote('q1')).rejects.toThrow('db');
  });
});
