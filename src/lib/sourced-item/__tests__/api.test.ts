import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchCanInformCost,
  fetchManualItemMode,
  fetchQuotationRequests,
  saveSourcedItem,
  uploadSupplierPhoto,
} from '../api';

const h = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), upload: vi.fn() }));

vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: h.rpc, untypedFrom: h.from }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ upload: h.upload }) } },
}));

const saved = {
  sourced_item_id: 'si-1',
  sourced_cost_id: null,
  name: 'Caixa de teste',
  price_status: 'a_confirmar',
  unit_price: null,
  motivo: 'sem_custo',
};

beforeEach(() => {
  h.rpc.mockReset();
  h.from.mockReset();
  h.upload.mockReset().mockResolvedValue({ error: null });
});

describe('chamadas do item fora do catálogo', () => {
  it('só manda o valor do fornecedor quando ele é informado', async () => {
    h.rpc.mockResolvedValue({ data: saved, error: null });
    const input = { organizationId: 'org', name: 'Caixa de teste', quantity: 10, note: 'n' };

    await saveSourcedItem(input);
    const without = h.rpc.mock.calls[0]?.[1].p_dados;
    expect(without).not.toHaveProperty('cost');
    expect(without).not.toHaveProperty('note');

    await saveSourcedItem({
      ...input,
      quoteItemId: 'qi-1',
      cost: {
        cost: 7.5,
        unit: 'cento',
        piecesPerUnit: null,
        engravingIncluded: true,
        freightIncluded: false,
        ipiIncluded: false,
      },
    });
    expect(h.rpc.mock.calls[1]?.[1].p_dados).toMatchObject({
      cost: 7.5,
      unit: 'cento',
      note: 'n',
      quote_item_id: 'qi-1',
      engraving_included: true,
    });
  });

  it('banco sem as funções ou sem a coluna não quebra a tela', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    await expect(fetchCanInformCost()).resolves.toBeNull();
    h.from.mockReturnValue({
      select: () => ({
        maybeSingle: () => Promise.resolve({ data: null, error: { code: '42703' } }),
        in: () => Promise.resolve({ data: null, error: { code: '42P01' } }),
      }),
    });
    await expect(fetchManualItemMode()).resolves.toBeNull();
    await expect(fetchQuotationRequests(['qi-1'])).resolves.toEqual(new Map());
  });

  it('fica com o último pedido de cotação de cada linha', async () => {
    const row = { quote_item_id: 'qi-1', quantity: 10, status: 'aberta' };
    h.from.mockReturnValue({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: [
              { ...row, revision: 2 },
              { ...row, revision: 1, status: 'cancelada' },
            ],
            error: null,
          }),
      }),
    });
    const latest = await fetchQuotationRequests(['qi-1']);
    expect(latest.get('qi-1')?.revision).toBe(2);
  });

  it('envia a foto para a pasta de quem está logado, sem substituir', async () => {
    const file = new File(['x'], 'orcamento fornecedor.pdf', { type: 'application/pdf' });
    const path = await uploadSupplierPhoto(file, 'u1');
    expect(path).toMatch(/^u1\/[0-9a-f-]+\.pdf$/);
    expect(h.upload).toHaveBeenCalledWith(path, file, {
      contentType: 'application/pdf',
      upsert: false,
    });
    await expect(
      uploadSupplierPhoto(new File(['x'], 'a.txt', { type: 'text/plain' }), 'u1'),
    ).rejects.toThrow('Envie uma imagem');
  });
});
