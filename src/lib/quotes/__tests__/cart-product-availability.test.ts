import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  findInactiveCartProducts,
  inactiveProductsMessage,
  isUuidLike,
  pickInactiveProducts,
} from '../cart-product-availability';

const PRODUCT_A = '11111111-1111-4111-8111-111111111111';
const PRODUCT_B = '22222222-2222-4222-8222-222222222222';

const queryState: { data: unknown; error: unknown; idsCalledWith: string[][] } = {
  data: [],
  error: null,
  idsCalledWith: [],
};

vi.mock('@/integrations/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  builder.select = vi.fn(() => builder);
  builder.in = vi.fn((_column: string, ids: string[]) => {
    queryState.idsCalledWith.push(ids);
    return builder;
  });
  builder.overrideTypes = vi.fn(() =>
    Promise.resolve({ data: queryState.data, error: queryState.error }),
  );
  return { supabase: { from: vi.fn(() => builder) } };
});

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { warn, error: vi.fn(), info: vi.fn() } }));

beforeEach(() => {
  queryState.data = [];
  queryState.error = null;
  queryState.idsCalledWith = [];
  warn.mockClear();
});

describe('isUuidLike', () => {
  it('aceita uuid e recusa id externo/SKU', () => {
    expect(isUuidLike(PRODUCT_A)).toBe(true);
    expect(isUuidLike('SKU-123')).toBe(false);
    expect(isUuidLike('')).toBe(false);
  });
});

describe('pickInactiveProducts', () => {
  const items = [
    { product_id: PRODUCT_A, product_name: 'Caneca inativa' },
    { product_id: PRODUCT_B, product_name: 'Caneca ativa' },
  ];

  it('devolve só o produto desativado, com o nome do carrinho', () => {
    const hits = pickInactiveProducts(items, [
      { id: PRODUCT_A, is_active: false },
      { id: PRODUCT_B, is_active: true },
    ]);
    expect(hits).toEqual([{ productId: PRODUCT_A, name: 'Caneca inativa' }]);
  });

  it('não trata produto desconhecido (fora da tabela) como inativo', () => {
    expect(pickInactiveProducts(items, [{ id: PRODUCT_B, is_active: true }])).toEqual([]);
  });

  it('ignora product_id não-uuid e usa o id como nome quando o item não tem nome', () => {
    const hits = pickInactiveProducts(
      [
        { product_id: 'SKU-123', product_name: 'Legado' },
        { product_id: PRODUCT_A, product_name: '   ' },
      ],
      [{ id: PRODUCT_A, is_active: false }],
    );
    expect(hits).toEqual([{ productId: PRODUCT_A, name: PRODUCT_A }]);
  });

  it('deduplica o mesmo produto repetido em linhas diferentes', () => {
    const hits = pickInactiveProducts(
      [
        { product_id: PRODUCT_A, product_name: 'Caneca' },
        { product_id: PRODUCT_A.toUpperCase(), product_name: 'Caneca' },
      ],
      [{ id: PRODUCT_A, is_active: false }],
    );
    expect(hits).toHaveLength(1);
  });
});

describe('findInactiveCartProducts', () => {
  it('consulta só ids uuid-like e devolve os inativos', async () => {
    queryState.data = [{ id: PRODUCT_A, is_active: false }];
    const hits = await findInactiveCartProducts([
      { product_id: PRODUCT_A, product_name: 'Caneca' },
      { product_id: 'SKU-123', product_name: 'Legado' },
    ]);
    expect(queryState.idsCalledWith).toEqual([[PRODUCT_A]]);
    expect(hits).toHaveLength(1);
    expect(hits[0].name).toBe('Caneca');
  });

  it('não consulta o banco quando nenhum item tem id uuid-like', async () => {
    const hits = await findInactiveCartProducts([{ product_id: 'SKU-1', product_name: 'X' }]);
    expect(hits).toEqual([]);
    expect(queryState.idsCalledWith).toEqual([]);
  });

  it('falha de leitura não bloqueia a venda: devolve vazio e loga', async () => {
    queryState.error = new Error('boom');
    const hits = await findInactiveCartProducts([
      { product_id: PRODUCT_A, product_name: 'Caneca' },
    ]);
    expect(hits).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('inactiveProductsMessage', () => {
  it('lista até 3 nomes e resume o resto', () => {
    expect(
      inactiveProductsMessage([
        { productId: PRODUCT_A, name: 'A' },
        { productId: PRODUCT_B, name: 'B' },
      ]),
    ).toBe('Produtos descontinuados no carrinho: A, B. Remova-os antes de gerar o orçamento.');

    const many = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({
      productId: `${i}`,
      name,
    }));
    expect(inactiveProductsMessage(many)).toContain('A, B, C e mais 2');
  });
});
