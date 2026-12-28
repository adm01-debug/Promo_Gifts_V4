import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  afterQuoteSaved,
  hydrateSourcedItems,
  repriceSourcedItem,
  requestPendingQuotes,
  sourcedCopy,
  withPendingQuotes,
} from '../lines';

const h = vi.hoisted(() => ({
  save: vi.fn(),
  cost: vi.fn(),
  can: vi.fn(),
  requests: vi.fn(),
  lines: vi.fn(),
  stored: vi.fn(),
  ask: vi.fn(),
  warning: vi.fn(),
}));

vi.mock('../api', () => ({
  saveSourcedItem: h.save,
  fetchStoredCost: h.cost,
  fetchCanInformCost: h.can,
  fetchQuotationRequests: h.requests,
  fetchSavedLines: h.lines,
  fetchStoredSourcedFields: h.stored,
  requestQuotation: h.ask,
}));
vi.mock('sonner', () => ({ toast: { warning: h.warning } }));

const ctx = { organizationId: 'org', userId: 'u1' };
const line = (over: Partial<QuoteItem> = {}): QuoteItem => ({
  product_id: '',
  product_name: 'Caixa de teste',
  product_sku: 'IT-000001',
  quantity: 10,
  unit_price: 0,
  price_status: 'a_confirmar',
  sourced_item_id: 'si-1',
  sourced_cost_id: 'sc-1',
  ...over,
});
const answer = (over = {}) => ({
  sourced_item_id: 'si-1',
  sourced_cost_id: null,
  name: 'Caixa de teste',
  price_status: 'a_confirmar',
  unit_price: null,
  ...over,
});
const stored = {
  source: 'vendedor',
  entered_cost: 7.5,
  unit: 'peca',
  pieces_per_unit: 1,
  supplier_name: 'Fornecedor X',
  photo_path: 'outra-pessoa/a.pdf',
};

beforeEach(() => {
  Object.values(h).forEach((fn) => fn.mockReset());
  h.requests.mockResolvedValue(new Map());
  h.lines.mockResolvedValue([{ id: 'qi-1', product_sku: 'IT-000001' }]);
});

describe('recalcular a linha', () => {
  it('linha salva vai com o id dela e sem valor de fornecedor', async () => {
    h.save.mockResolvedValue(answer({ sourced_cost_id: 'sc-9' }));
    await repriceSourcedItem(line({ id: 'qi-1' }), ctx);
    expect(h.save).toHaveBeenCalledTimes(1);
    expect(h.save.mock.calls[0]?.[0]).toMatchObject({ quoteItemId: 'qi-1', quantity: 10 });
    expect(h.save.mock.calls[0]?.[0]).not.toHaveProperty('cost');
    expect(h.cost).not.toHaveBeenCalled();
  });

  it('linha nova de quem está liberado reenvia o que ele informou', async () => {
    h.save.mockResolvedValue(answer());
    h.cost.mockResolvedValue(stored);
    h.can.mockResolvedValue(true);
    await repriceSourcedItem(line(), ctx);
    expect(h.save.mock.calls[1]?.[0]).toMatchObject({
      photoPath: null,
      supplierName: 'Fornecedor X',
      cost: { cost: 7.5, unit: 'peca' },
    });
  });

  it.each([
    ['sem liberação', stored, false],
    ['cotação de Compras', { ...stored, source: 'compras' }, true],
    ['cotação que ele não lê', null, true],
  ])('%s: não reenvia valor nenhum', async (_label, row, can) => {
    h.save.mockResolvedValue(answer());
    h.cost.mockResolvedValue(row);
    h.can.mockResolvedValue(can);
    await repriceSourcedItem(line(), ctx);
    expect(h.save).toHaveBeenCalledTimes(1);
  });
});

describe('cópia do orçamento', () => {
  it('confere o valor com a cotação da linha original', async () => {
    h.save.mockResolvedValue(
      answer({ price_status: 'firme', unit_price: 99, sourced_cost_id: 'sc-1' }),
    );
    const copy = await sourcedCopy(line({ id: 'qi-1' }), ctx);
    expect(h.save.mock.calls[0]?.[0]).toMatchObject({ quoteItemId: 'qi-1' });
    expect(copy).toMatchObject({ unit_price: 99, price_status: 'firme', sourced_cost_id: 'sc-1' });
    expect(copy.product_sku).not.toBe('IT-000001');
  });

  it('item do catálogo não muda nem consulta', async () => {
    const catalog = { product_id: 'p', product_name: 'n', quantity: 1, unit_price: 1 };
    await expect(sourcedCopy(catalog, ctx)).resolves.toEqual({});
    expect(h.save).not.toHaveBeenCalled();
  });
});

describe('depois de salvar o orçamento', () => {
  it('devolve o mesmo orçamento salvo', async () => {
    const saved = { id: 'q1', total: 3 };
    await expect(withPendingQuotes([line()])(saved)).resolves.toBe(saved);
    expect(h.ask).toHaveBeenCalledTimes(1);
  });

  it('pede a cotação da linha em confirmação que ainda não tem pedido', async () => {
    const item = line({ quote_request: { supplier_name: 'Fornecedor X' } });
    await expect(
      requestPendingQuotes('q1', [item, line({ price_status: 'firme' })]),
    ).resolves.toEqual([]);
    expect(h.ask).toHaveBeenCalledTimes(1);
    expect(h.ask).toHaveBeenCalledWith('qi-1', { supplier_name: 'Fornecedor X' });
  });

  it.each([
    ['aberta', 10, 0],
    ['aberta', 5, 1],
    ['respondida', 5, 0],
    ['sem_fornecedor', 10, 0],
  ])('pedido %s para %s peças gera %s pedido novo', async (status, quantity, calls) => {
    h.requests.mockResolvedValue(new Map([['qi-1', { status, quantity, revision: 1 }]]));
    await requestPendingQuotes('q1', [line({ id: 'qi-1' })]);
    expect(h.ask).toHaveBeenCalledTimes(calls);
  });

  it('falha no pedido avisa o motivo sem desfazer o que foi salvo', async () => {
    h.ask.mockRejectedValue({ hint: 'item_fora_vendedor_sem_dp' });
    await expect(afterQuoteSaved('q1', [line()])).resolves.toBeUndefined();
    expect(h.warning).toHaveBeenCalledTimes(1);
    expect(h.warning.mock.calls[0]?.[1].description).toContain('Departamento Pessoal');
  });

  it('orçamento sem item cotado não consulta nada', async () => {
    await afterQuoteSaved('q1', [
      { product_id: 'p', product_name: 'n', quantity: 1, unit_price: 1 },
    ]);
    expect(h.lines).not.toHaveBeenCalled();
    expect(h.warning).not.toHaveBeenCalled();
  });

  it('completa os itens lidos com a situação gravada', async () => {
    h.stored.mockResolvedValue([
      { id: 'qi-1', sourced_item_id: 'si-1', price_status: 'a_confirmar' },
    ]);
    const items = [line({ id: 'qi-1', sourced_item_id: undefined, price_status: undefined })];
    await hydrateSourcedItems(items);
    expect(items[0]).toMatchObject({ sourced_item_id: 'si-1', price_status: 'a_confirmar' });
  });
});
