import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QuantityCalculator } from '../QuantityCalculator';
import { InlinePriceCalculator } from '../../InlinePriceCalculator';
import { dbInvoke, type InvokeOptions } from '@/lib/db/postgrest';

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: vi.fn().mockResolvedValue({ records: [] }),
}));

const baseProps = {
  customQuantity: 250,
  onQuantityChange: vi.fn(),
  minQuantity: 50,
  unitPrice: 10,
  total: 2500,
  discount: 0,
  formatPrice: (n: number) => `R$ ${n}`,
};

const addButton = () => screen.getByRole('button', { name: /^Orçar 250 un$/ });

describe('QuantityCalculator — botão "Orçar N un" (PM-05)', () => {
  it.each([
    ['compacto', true],
    ['expandido', false],
  ])(
    'modo %s: clicar chama onAddToQuote com a quantidade e o preço unitário exibido',
    (_label, compact) => {
      const onAddToQuote = vi.fn();
      render(
        <TooltipProvider>
          <QuantityCalculator {...baseProps} compact={compact} onAddToQuote={onAddToQuote} />
        </TooltipProvider>,
      );
      fireEvent.click(addButton());
      expect(onAddToQuote).toHaveBeenCalledTimes(1);
      expect(onAddToQuote).toHaveBeenCalledWith(250, 10);
    },
  );

  it('sem onAddToQuote não renderiza botão inerte', () => {
    render(
      <TooltipProvider>
        <QuantityCalculator {...baseProps} compact />
      </TooltipProvider>,
    );
    expect(screen.queryByRole('button', { name: /ao\s*Orçamento/ })).toBeNull();
  });

  it('InlinePriceCalculator repassa onAddToQuote com a quantidade atual', () => {
    const onAddToQuote = vi.fn();
    render(
      <TooltipProvider>
        <InlinePriceCalculator
          productName="Caneca"
          basePrice={10}
          minQuantity={250}
          defaultOpen
          onAddToQuote={onAddToQuote}
        />
      </TooltipProvider>,
    );
    fireEvent.click(addButton());
    expect(onAddToQuote).toHaveBeenCalledWith(250, 10);
  });

  it('InlinePriceCalculator repassa o preço da faixa da quantidade, não o preço base', async () => {
    const rows: Record<string, unknown[]> = {
      product_variants: [{ id: 'var-1' }],
      v_variant_sale_prices_public: [
        { id: 'src-1', sale_price_1: 5, min_qty_1: 100, sale_price_2: 4, min_qty_2: 500 },
      ],
    };
    vi.mocked(dbInvoke).mockImplementation(<T,>(opts: InvokeOptions) =>
      Promise.resolve({ records: (rows[opts.table] ?? []) as T[], count: null }),
    );
    const onAddToQuote = vi.fn();
    render(
      <TooltipProvider>
        <InlinePriceCalculator
          productId="prod-1"
          productName="Caneca"
          basePrice={10}
          minQuantity={100}
          defaultOpen
          onAddToQuote={onAddToQuote}
        />
      </TooltipProvider>,
    );
    // Faixa 500+ un: custo 4 × markup (10/5) = R$ 8,00/un.
    await waitFor(() => expect(screen.getAllByText(/8,00/).length).toBeGreaterThan(0));
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: /^Orçar 500 un$/ }));
    expect(onAddToQuote).toHaveBeenCalledWith(500, 8);
  });

  // DD-134 (decisão do dono, 08/12/2026): fora da faixa do fornecedor = preço a confirmar.
  it('Só Marcas: quantidade abaixo da referência mostra "Preço a confirmar" e não deixa orçar', async () => {
    const rows: Record<string, unknown[]> = {
      product_variants: [{ id: 'var-1' }],
      // Preço sem quantidade (sale_price_2) não pode virar faixa.
      v_variant_sale_prices_public: [
        { id: 'src-1', sale_price_1: 5, min_qty_1: 25, sale_price_2: 6 },
      ],
    };
    vi.mocked(dbInvoke).mockImplementation(<T,>(opts: InvokeOptions) =>
      Promise.resolve({ records: (rows[opts.table] ?? []) as T[], count: null }),
    );
    const onAddToQuote = vi.fn();
    render(
      <TooltipProvider>
        <InlinePriceCalculator
          productId="prod-1"
          productName="Caneca"
          basePrice={10}
          minQuantity={1}
          defaultOpen
          onAddToQuote={onAddToQuote}
        />
      </TooltipProvider>,
    );
    await waitFor(() => expect(screen.getAllByText(/10,00/).length).toBeGreaterThan(0));
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '24' } });
    expect(screen.getByText('Preço a confirmar')).toBeTruthy();
    const botao = screen.getByRole('button', { name: /^Orçar 24 un$/ }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.click(botao);
    expect(onAddToQuote).not.toHaveBeenCalled();

    // Na quantidade de referência volta a ter preço: custo 5 × markup (10/5) = R$ 10,00/un.
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '25' } });
    expect(screen.queryByText('Preço a confirmar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Orçar 25 un$/ }));
    expect(onAddToQuote).toHaveBeenCalledWith(25, 10);
  });
});
