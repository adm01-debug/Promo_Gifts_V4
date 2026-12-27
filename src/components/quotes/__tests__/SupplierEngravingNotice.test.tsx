import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngravingItem } from '@/lib/engraving-supply/item';
import { SupplierEngravingNotice } from '../SupplierEngravingNotice';

const h = vi.hoisted(() => ({ fetchItem: vi.fn(), fetchRule: vi.fn() }));

vi.mock('@/lib/engraving-supply/api', () => ({
  fetchItemEngraving: h.fetchItem,
  fetchSupplyRule: h.fetchRule,
  fetchTechniqueGroup: vi.fn(),
}));

const result = {
  mode: 'inclusa',
  included_text: 'Laser em 1 lado',
  supplier_lead_days: 10,
  min_quantity: 50,
  sale_unit_extra: 1.5,
  rule_id: 'r1',
  origem: 'fornecedor',
  bloqueio: null,
};
const item: EngravingItem = {
  product_id: 'p1',
  quantity: 100,
  unit_price: 21.5,
  engraving_source: 'fornecedor',
  engraving_rule_id: 'r1',
  engraving_sale_unit_extra: 1.5,
};

function renderNotice(current: EngravingItem, onChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <SupplierEngravingNotice item={current} onChange={onChange} />
    </QueryClientProvider>,
  );
  return { ...view, onChange };
}

beforeEach(() => {
  h.fetchItem.mockReset().mockResolvedValue(result);
  h.fetchRule.mockReset().mockResolvedValue(null);
});

describe('aviso de gravação do fornecedor', () => {
  it('mostra o que vem gravado e só troca com motivo', async () => {
    const { onChange } = renderNotice(item);
    expect(
      await screen.findByText('Gravação inclusa pelo fornecedor: Laser em 1 lado'),
    ).toBeInTheDocument();
    expect(screen.getByText('Prazo do fornecedor: 10 dias úteis.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gravar por fora' }));
    const confirm = screen.getByRole('button', { name: 'Confirmar' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Motivo para gravar por fora'), {
      target: { value: 'outro' },
    });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Qual o motivo'), { target: { value: 'bordado' } });
    fireEvent.click(confirm);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        engraving_source: 'promo',
        engraving_reason: 'outro',
        unit_price: 20,
      }),
    );
  });

  it('diz o motivo do bloqueio em português', async () => {
    h.fetchItem.mockResolvedValue({ ...result, bloqueio: 'quantidade_minima' });
    renderNotice({ product_id: 'p1', quantity: 10, unit_price: 20 });
    expect(await screen.findByText(/abaixo do mínimo do fornecedor/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sem a função no banco, não mostra nada', async () => {
    h.fetchItem.mockResolvedValue(null);
    const { container } = renderNotice({ product_id: 'p1', quantity: 10, unit_price: 20 });
    await waitFor(() => expect(h.fetchItem).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
