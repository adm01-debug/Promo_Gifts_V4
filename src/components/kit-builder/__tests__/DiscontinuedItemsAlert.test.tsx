import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscontinuedItemsAlert } from '../DiscontinuedItemsAlert';
import type { KitBox, KitItem } from '@/lib/kit-builder';

const dbInvoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));

const item: KitItem = {
  id: 'item-1',
  name: 'Caneca',
  sku: 'CAN-1',
  imageUrl: null,
  price: 10,
  width: 5,
  height: 5,
  depth: 5,
  volume: 125,
  quantity: 1,
};
const box: KitBox = {
  id: 'box-1',
  name: 'Caixa kraft',
  sku: 'CX-1',
  imageUrl: null,
  price: 8,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8000,
};

let activeClient: QueryClient | null = null;

// `clear()` no `afterEach`: a query key e a falha ficavam no cache do módulo
// entre casos e o teste de erro reprovava por "unhandled rejection" herdada.
afterEach(() => {
  cleanup();
  activeClient?.clear();
  activeClient = null;
});

function renderAlert(onReplace?: (line: { isBox: boolean; lineId: string }) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClient = client;
  return render(
    <QueryClientProvider client={client}>
      <DiscontinuedItemsAlert items={[item]} box={box} onReplace={onReplace} />
    </QueryClientProvider>,
  );
}

describe('DiscontinuedItemsAlert', () => {
  beforeEach(() => dbInvoke.mockReset());

  it('aponta a caixa que o catálogo não devolve mais', async () => {
    dbInvoke.mockResolvedValue({ records: [{ id: 'item-1', active: true }] });
    renderAlert();

    expect(await screen.findByText('1 produto fora do catálogo')).toBeInTheDocument();
    expect(screen.getByText('Caixa kraft')).toBeInTheDocument();
    expect(screen.queryByText('Caneca')).not.toBeInTheDocument();
  });

  it('oferece a troca em cada linha e diz qual linha trocar', async () => {
    dbInvoke.mockResolvedValue({ records: [] });
    const onReplace = vi.fn();
    renderAlert(onReplace);

    fireEvent.click(await screen.findByRole('button', { name: 'Trocar Caneca' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar Caixa kraft' }));

    expect(onReplace).toHaveBeenNthCalledWith(1, { isBox: false, lineId: 'item-1:base' });
    expect(onReplace).toHaveBeenNthCalledWith(2, { isBox: true, lineId: 'box-1' });
  });

  it('fica em silêncio quando tudo continua ativo', async () => {
    dbInvoke.mockResolvedValue({
      records: [
        { id: 'item-1', active: true },
        { id: 'box-1', active: true },
      ],
    });
    const { container } = renderAlert();

    await waitFor(() => expect(dbInvoke).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('diz que não conferiu quando a consulta falha', async () => {
    dbInvoke.mockResolvedValue(Promise.reject(new Error('offline')));
    renderAlert();

    // `waitFor` drena o ciclo da query ANTES do fim do teste; sem isso o
    // Vitest reprova a rejeição como erro não tratado (config do repo).
    await waitFor(() =>
      expect(
        screen.getByText('Não foi possível conferir se os produtos do kit continuam no catálogo.'),
      ).toBeInTheDocument(),
    );
  });
});
