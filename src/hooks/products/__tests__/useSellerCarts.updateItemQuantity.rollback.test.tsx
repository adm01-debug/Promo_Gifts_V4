/**
 * Falha de gravação no carrinho, contra o `useSellerCarts` real: o que o vendedor
 * vê tem de voltar ao que está no banco, e "removido" só vale com linha apagada.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSellerCarts } from '../useSellerCarts';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: toastError } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'seller-1' } }) }));

type Result = { data: unknown; error: { message: string } | null };
type Op = 'delete' | 'select' | 'update';

const item = { id: 'item-1', cart_id: 'cart-1', product_id: 'p1', quantity: 10, product_price: 5 };
const cartRow = { id: 'cart-1', seller_id: 'seller-1', seller_cart_items: [item] };

let writeResult: () => Promise<Result>;
// Depois da carga, a releitura da lista não responde: assim só o rollback do hook
// pode desfazer o valor otimista (o refetch de onSettled não mascara a falha).
let listFrozen = false;
const writes: Array<{ table: string; op: Op; payload?: unknown }> = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      let op: Op = 'select';
      let single = false;
      let payload: unknown;
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        maybeSingle: () => {
          single = true;
          return builder;
        },
        update: (value: unknown) => {
          op = 'update';
          payload = value;
          return builder;
        },
        delete: () => {
          op = 'delete';
          return builder;
        },
        then: (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => {
          if (op === 'select' && !single && listFrozen) return new Promise(() => {});
          if (op === 'select') {
            const data = single ? cartRow : [cartRow];
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          }
          writes.push({ table, op, payload });
          return writeResult().then(resolve, reject);
        },
      };
      return builder;
    },
  },
}));

async function mountCarts() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { result } = renderHook(() => useSellerCarts(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.carts).toHaveLength(1));
  listFrozen = true;
  return result;
}

const quantityOf = (result: Awaited<ReturnType<typeof mountCarts>>) =>
  result.current.carts[0]?.items[0]?.quantity;

beforeEach(() => {
  listFrozen = false;
  writes.length = 0;
  toastError.mockClear();
  writeResult = () => Promise.resolve({ data: [{ id: 'cart-1' }], error: null });
});

describe('useSellerCarts — falha ao gravar', () => {
  it('mostra a nova quantidade na hora e volta à anterior se o banco recusar', async () => {
    let answer!: (r: Result) => void;
    writeResult = () => new Promise<Result>((resolve) => (answer = resolve));
    const result = await mountCarts();

    act(() => result.current.updateItemQuantity.mutate({ itemId: 'item-1', quantity: 25 }));
    await waitFor(() => expect(quantityOf(result)).toBe(25));
    await waitFor(() => expect(writes).toHaveLength(1));

    await act(async () => answer({ data: null, error: { message: 'sem permissão' } }));
    await waitFor(() => expect(result.current.updateItemQuantity.isError).toBe(true));
    await waitFor(() => expect(quantityOf(result)).toBe(10));
    expect(toastError).toHaveBeenCalledWith(
      'Não foi possível atualizar a quantidade',
      expect.anything(),
    );
  });

  it.each([
    [0, 1],
    [-3, 1],
    [2.9, 2],
    [5_000_000, 999_999],
  ])('grava a quantidade %s como %s', async (quantity, stored) => {
    const result = await mountCarts();
    await act(() => result.current.updateItemQuantity.mutateAsync({ itemId: 'item-1', quantity }));
    expect(writes).toEqual([
      { table: 'seller_cart_items', op: 'update', payload: { quantity: stored } },
    ]);
  });

  it('devolve o item à lista se a remoção falhar', async () => {
    writeResult = () => Promise.resolve({ data: null, error: { message: 'rede' } });
    const result = await mountCarts();

    await act(() =>
      expect(result.current.removeItem.mutateAsync('item-1')).rejects.toMatchObject({
        message: 'rede',
      }),
    );

    await waitFor(() => expect(result.current.carts[0]?.items).toHaveLength(1));
    expect(toastError).toHaveBeenCalledWith('Não foi possível remover o item', expect.anything());
  });

  it('não dá o carrinho por removido quando o banco não apaga linha nenhuma', async () => {
    writeResult = () => Promise.resolve({ data: [], error: null });
    const result = await mountCarts();

    await act(() => expect(result.current.deleteCart.mutateAsync('cart-1')).rejects.toThrow());

    expect(result.current.carts).toHaveLength(1);
    expect(toastError).toHaveBeenCalledWith('Carrinho não foi removido', expect.anything());
  });
});
