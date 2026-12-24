/**
 * Guarda: "Falar com o comercial" no passo de caixa precisa levar a composição
 * do kit. Antes navegava para /orcamentos sem nada, e o cliente caía numa lista
 * vazia tendo de remontar o kit.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { BoxSelector } from '../BoxSelector';
import type { KitItem } from '@/lib/kit-builder';

const kitItems = [
  { id: 'p1', name: 'Caneca Porcelana', sku: 'C1', quantity: 50, price: 10, volume: 1 },
  { id: 'p2', name: 'Squeeze 500ml', sku: 'S1', quantity: 20, price: 12, volume: 1 },
] as unknown as KitItem[];

function renderSelector() {
  return render(
    <MemoryRouter>
      <BoxSelector
        boxes={[]}
        allBoxes={[]}
        selectedBox={null}
        kitItems={kitItems}
        kitName="Kit Dia das Mães"
        isLoading={false}
        filters={{}}
        onFiltersChange={() => undefined}
        onSelect={() => undefined}
        onClear={() => undefined}
      />
    </MemoryRouter>,
  );
}

describe('BoxSelector — falar com o comercial', () => {
  const openSpy = vi.fn();

  beforeEach(() => {
    openSpy.mockReset();
    vi.spyOn(window, 'open').mockImplementation(openSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('abre o WhatsApp com a composição do kit, e não a lista de orçamentos', async () => {
    renderSelector();

    await userEvent.click(screen.getByRole('button', { name: /falar com o comercial/i }));

    await waitFor(() => expect(openSpy).toHaveBeenCalledTimes(1));
    const url = String(openSpy.mock.calls[0][0]);
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);

    const message = decodeURIComponent(url.replace('https://wa.me/?text=', ''));
    expect(message).toContain('*Kit Dia das Mães*');
    expect(message).toContain('• 50x Caneca Porcelana');
    expect(message).toContain('• 20x Squeeze 500ml');
    expect(message).toContain('nenhuma caixa está disponível com os filtros atuais');
  });
});
