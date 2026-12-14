import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import { quoteLifecycleService } from '@/services/quoteLifecycleService';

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

describe('quoteLifecycleService.convertQuoteToOrder', () => {
  it('passa vendedor e organização e devolve o pedido', async () => {
    rpc.mockResolvedValue({
      data: { id: 'o1', order_number: '1001', status: 'confirmed' },
      error: null,
    });
    const out = await quoteLifecycleService.convertQuoteToOrder({
      quoteId: 'q1',
      sellerId: 's1',
      organizationId: 'org1',
    });
    expect(rpc).toHaveBeenCalledWith('convert_quote_to_order', {
      p_quote_id: 'q1',
      p_seller_id: 's1',
      p_organization_id: 'org1',
    });
    expect(out.order_number).toBe('1001');
  });

  it('omite p_organization_id quando não informado', async () => {
    rpc.mockResolvedValue({ data: { id: 'o1' }, error: null });
    await quoteLifecycleService.convertQuoteToOrder({ quoteId: 'q1', sellerId: 's1' });
    expect(rpc).toHaveBeenCalledWith('convert_quote_to_order', {
      p_quote_id: 'q1',
      p_seller_id: 's1',
    });
  });

  it('erro de duplicidade vira mensagem de negócio', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'Este orçamento já foi convertido em pedido' },
    });
    await expect(
      quoteLifecycleService.convertQuoteToOrder({ quoteId: 'q1', sellerId: 's1' }),
    ).rejects.toThrow(/já foi convertido/);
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
