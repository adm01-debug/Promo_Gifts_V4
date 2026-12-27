import { useState, type ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SourcedItemDialog } from '../SourcedItemDialog';

const h = vi.hoisted(() => ({
  save: vi.fn(),
  lookalikes: vi.fn(),
  upload: vi.fn(),
  crm: vi.fn(),
}));

vi.mock('@/lib/sourced-item/api', () => ({
  PHOTO_ACCEPT: 'application/pdf',
  saveSourcedItem: h.save,
  uploadSupplierPhoto: h.upload,
  fetchLookalikes: h.lookalikes,
  fetchCanInformCost: vi.fn(),
  fetchManualItemMode: vi.fn(),
  fetchQuotationRequests: vi.fn(),
  requestQuotation: vi.fn(),
}));
vi.mock('@/lib/crm-db', () => ({ invokeCrmDb: h.crm }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/common/useCurrentOrgId', () => ({ useCurrentOrgId: () => 'org' }));

// Valores inventados: o custo digitado e o preço devolvido não têm relação real.
const COST = '7,31';
const answer = (over = {}) => ({
  sourced_item_id: 'si-1',
  sourced_cost_id: 'sc-1',
  name: 'Caixa de teste',
  price_status: 'firme',
  unit_price: 99,
  faixa_de_venda: { de: 41, ate: 143 },
  ...over,
});

const onAdd = vi.fn();
const onPick = vi.fn();
const onClose = vi.fn();

function Wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const open = (canInformCost: boolean) =>
  render(
    <SourcedItemDialog
      organizationId="org"
      userId="u1"
      canInformCost={canInformCost}
      initialName="Caixa de teste"
      onAdd={onAdd}
      onClose={onClose}
      onPickCatalog={onPick}
    />,
    { wrapper: Wrapper },
  );

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const consoleText: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  consoleText.length = 0;
  for (const method of ['debug', 'error', 'info', 'log', 'warn'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      consoleText.push(args.map((a) => JSON.stringify(a) ?? '').join(' '));
    });
  }
  h.lookalikes.mockResolvedValue([]);
  h.crm.mockResolvedValue({ data: [] });
});

afterEach(() => vi.restoreAllMocks());

describe('quadro do item fora do catálogo', () => {
  it('sem liberação não há campo de valor e o pedido sai sem ele', async () => {
    h.save.mockResolvedValue(
      answer({ price_status: 'a_confirmar', unit_price: null, sourced_cost_id: null }),
    );
    open(false);
    expect(screen.queryByTestId('sourced-item-cost')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Calcular preço' })).toBeNull();
    type('Quantidade', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Pedir cotação' }));

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0]?.[0].cost).toBeNull();
    expect(onAdd.mock.calls[0]?.[0]).toMatchObject({
      quantity: 10,
      unit_price: 0,
      price_status: 'a_confirmar',
      sourced_item_id: 'si-1',
    });
  });

  it('sem liberação não mostra a faixa, mesmo que o banco a mande', async () => {
    h.save.mockResolvedValue(answer({ motivo: 'confirmado_por_compras' }));
    open(false);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir cotação' }));
    const result = await screen.findByTestId('sourced-item-result');
    expect(result).toHaveTextContent('Valor confirmado por Compras.');
    expect(result).not.toHaveTextContent('parecidos');
  });

  it('liberado calcula, vê o preço e a faixa, e adiciona sem guardar o valor na linha', async () => {
    h.save.mockResolvedValue(answer());
    open(true);
    type('Quantidade', '10');
    type('Fornecedor', 'Fornecedor X');
    type('Valor (R$)', COST);
    fireEvent.click(screen.getByRole('button', { name: 'Calcular preço' }));

    const result = await screen.findByTestId('sourced-item-result');
    expect(result).toHaveTextContent('99,00');
    expect(result).toHaveTextContent('990,00');
    expect(result).toHaveTextContent('parecidos');
    expect(h.save.mock.calls[0]?.[0].cost.cost).toBe(7.31);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar ao orçamento' }));
    expect(JSON.stringify(onAdd.mock.calls[0]?.[0])).not.toMatch(/7[.,]31/);
    expect(consoleText.join(' ')).not.toMatch(/7[.,]31/);
  });

  it('mudou a quantidade: é preciso calcular de novo', async () => {
    h.save.mockResolvedValue(answer());
    open(true);
    type('Fornecedor', 'Fornecedor X');
    type('Valor (R$)', COST);
    fireEvent.click(screen.getByRole('button', { name: 'Calcular preço' }));
    await screen.findByTestId('sourced-item-result');
    type('Quantidade', '3');
    expect(screen.queryByTestId('sourced-item-result')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Adicionar ao orçamento' })).toBeNull();
  });

  it('erro do banco vira frase própria, sem o detalhe da linha recusada', async () => {
    h.save.mockRejectedValue({
      hint: 'item_fora_foto',
      message: 'x',
      details: `Failing row contains (${COST}).`,
    });
    open(true);
    type('Fornecedor', 'Fornecedor X');
    type('Valor (R$)', COST);
    fireEvent.click(screen.getByRole('button', { name: 'Calcular preço' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('foto do orçamento');
    expect(alert).not.toHaveTextContent('Failing row');
    expect(consoleText.join(' ')).not.toContain(COST);
  });

  it('mostra os parecidos e leva ao catálogo ou a outro fornecedor', async () => {
    h.lookalikes.mockResolvedValue([
      { product_id: 'p1', name: 'Caixa igual', sku: 'CX1', sale_price: 12, stock_quantity: 4 },
    ]);
    h.save.mockResolvedValue(answer({ price_status: 'a_confirmar', unit_price: null }));
    open(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Outro fornecedor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pedir cotação' }));
    await waitFor(() => expect(h.save).toHaveBeenCalled());
    expect(h.save.mock.calls[0]?.[0]).toMatchObject({
      catalogProductId: 'p1',
      name: 'Caixa igual',
    });

    type('Nome do item', 'Caixa igual 2');
    fireEvent.click(await screen.findByRole('button', { name: 'Usar este' }));
    expect(onPick).toHaveBeenCalledWith('Caixa igual');
    expect(onClose).toHaveBeenCalled();
  });
});
