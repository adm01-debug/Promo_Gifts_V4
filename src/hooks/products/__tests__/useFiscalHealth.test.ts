/**
 * Contrato de leitura de `product_fiscal` / `ncm_codes` / `products` e da
 * classificação que a tela /admin/saude-fiscal exibe.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

interface Resposta {
  data: unknown[] | null;
  error: unknown;
  count?: number | null;
}

const chamadas: string[] = [];
const paginasPorTabela = new Map<string, unknown[][]>();
const indicePorTabela = new Map<string, number>();

function criarChain(tabela: string) {
  let chave = tabela;
  const chain = {
    select(colunas: string, opts?: { count?: string; head?: boolean }) {
      if (opts?.head) {
        chave = `${tabela}#count`;
        chamadas.push(`${tabela}.select(count)`);
      } else {
        chamadas.push(`${tabela}.select(${colunas})`);
      }
      return chain;
    },
    not(coluna: string, op: string, valor: unknown) {
      chamadas.push(`${tabela}.not(${coluna} ${op} ${String(valor)})`);
      return chain;
    },
    or(filtro: string) {
      chamadas.push(`${tabela}.or(${filtro})`);
      return chain;
    },
    in(coluna: string, valores: unknown[]) {
      chamadas.push(`${tabela}.in(${coluna}=${valores.length})`);
      return chain;
    },
    order(coluna: string) {
      chamadas.push(`${tabela}.order(${coluna})`);
      return chain;
    },
    limit(n: number) {
      chamadas.push(`${tabela}.limit(${n})`);
      return chain;
    },
    range(de: number, ate: number) {
      chamadas.push(`${tabela}.range(${de}-${ate})`);
      return chain;
    },
    then(resolve: (r: Resposta) => unknown) {
      const i = indicePorTabela.get(chave) ?? 0;
      indicePorTabela.set(chave, i + 1);
      const pagina = (paginasPorTabela.get(chave) ?? [])[i] ?? [];
      return Promise.resolve(resolve({ data: pagina, error: null, count: pagina.length }));
    },
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => criarChain(tabela) },
}));

// `useQuery` devolve as próprias opções: o teste roda só a `queryFn`, sem React.
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

import {
  classificarLinhasFiscais,
  normalizarNcm,
  preenchido,
  useFiscalHealth,
  type FiscalHealth,
} from '../useFiscalHealth';

beforeEach(() => {
  chamadas.length = 0;
  paginasPorTabela.clear();
  indicePorTabela.clear();
});

function extrairQueryFn<R>(resultado: unknown): () => Promise<R> {
  const opts = resultado as { queryFn?: () => Promise<R> };
  if (typeof opts.queryFn !== 'function') throw new Error('queryFn ausente');
  return opts.queryFn;
}

function referencia(entradas: Array<[string, boolean]>) {
  return new Map(entradas.map(([codigo, temAliquota]) => [codigo, { temAliquota }]));
}

describe('normalizarNcm', () => {
  it('reduz o campo livre a dígitos', () => {
    expect(normalizarNcm('3926.90.90')).toBe('39269090');
    expect(normalizarNcm(' 3926 90 90 ')).toBe('39269090');
    expect(normalizarNcm(null)).toBe('');
  });
});

describe('preenchido', () => {
  it('trata espaço em branco como vazio', () => {
    expect(preenchido('x')).toBe(true);
    expect(preenchido('   ')).toBe(false);
    expect(preenchido(null)).toBe(false);
  });
});

describe('classificarLinhasFiscais', () => {
  const linha = (over: Record<string, unknown> = {}) => ({
    product_id: 'p1',
    ncm_code: '39269090',
    ncm_id: 'n1',
    ipi_rate: null,
    ean: null,
    cest: null,
    cst_icms: null,
    ...over,
  });

  it('separa código fora da referência de código sem alíquota', () => {
    const r = classificarLinhasFiscais(
      [
        linha({ product_id: 'p1', ncm_code: '39269090' }),
        linha({ product_id: 'p2', ncm_code: '9999.99.99' }),
        linha({ product_id: 'p3', ncm_code: '99999999' }),
      ],
      referencia([['39269090', false]]),
    );
    expect(r.semAliquota).toBe(1);
    expect(r.fora.map((f) => f.productId)).toEqual(['p2', 'p3']);
    // Os dois lançamentos trazem o mesmo código escrito de formas diferentes.
    expect(r.codigosDistintosFora).toBe(1);
  });

  it('não conta linha sem código como fora da referência', () => {
    const r = classificarLinhasFiscais(
      [linha({ ncm_code: null }), linha({ ncm_code: '   ' })],
      referencia([]),
    );
    expect(r.fora).toEqual([]);
    expect(r.semAliquota).toBe(0);
  });

  it('acusa os campos que não têm nenhum valor em todo o conjunto', () => {
    const r = classificarLinhasFiscais(
      [linha({ ean: '789', cest: null, cst_icms: '00' })],
      referencia([['39269090', true]]),
    );
    expect(r.camposVazios).toEqual(['CEST']);
  });

  it('preserva o código como foi digitado para quem vai corrigir', () => {
    const r = classificarLinhasFiscais(
      [linha({ ncm_code: '9999.99.99', ncm_id: null })],
      referencia([]),
    );
    expect(r.fora[0]).toEqual({
      productId: 'p1',
      codigoDigitado: '9999.99.99',
      temVinculo: false,
    });
  });
});

describe('useFiscalHealth', () => {
  it('pagina a referência e os lançamentos fiscais em vez de parar em 1.000', async () => {
    paginasPorTabela.set('ncm_codes', [
      Array.from({ length: 1000 }, (_, i) => ({
        code: String(10000000 + i),
        ipi_rate: 5,
        updated_at: '2026-03-25T18:58:55Z',
      })),
      [{ code: '39269090', ipi_rate: null, updated_at: '2026-03-26T00:00:00Z' }],
    ]);
    paginasPorTabela.set('product_fiscal', [
      Array.from({ length: 1000 }, (_, i) => ({
        product_id: `p${i}`,
        ncm_code: '39269090',
        ncm_id: 'n1',
        ipi_rate: null,
        ean: null,
        cest: null,
        cst_icms: null,
      })),
      [],
    ]);

    const dados = await extrairQueryFn<FiscalHealth>(useFiscalHealth())();

    expect(chamadas).toContain('ncm_codes.range(0-999)');
    expect(chamadas).toContain('ncm_codes.range(1000-1999)');
    expect(chamadas).toContain('product_fiscal.range(0-999)');
    expect(chamadas).toContain('product_fiscal.range(1000-1999)');
    expect(dados.referenciaTotal).toBe(1001);
    expect(dados.referenciaSemAliquota).toBe(1);
    expect(dados.referenciaAtualizadaEm).toBe('2026-03-26T00:00:00Z');
    expect(dados.linhasFiscais).toBe(1000);
    expect(dados.semAliquota).toBe(1000);
    expect(dados.truncado).toBe(false);
  });

  it('exclui produto apagado da fila e conta estoque travado', async () => {
    paginasPorTabela.set('ncm_codes', [[]]);
    paginasPorTabela.set('product_fiscal', [[]]);
    paginasPorTabela.set('products', [
      [
        {
          id: 'p1',
          name: 'Caneca',
          sku_promo: 'CAN-1',
          supplier_id: 'f1',
          stock_quantity: 900,
          is_active: true,
          ncm_code: null,
        },
        {
          id: 'p2',
          name: 'Boné',
          sku_promo: 'BON-1',
          supplier_id: null,
          stock_quantity: 100,
          is_active: false,
          ncm_code: '',
        },
      ],
    ]);
    paginasPorTabela.set('products#count', [Array.from({ length: 42 }, () => ({ id: 'x' }))]);
    paginasPorTabela.set('suppliers', [[{ id: 'f1', name: 'Fornecedor A' }]]);

    const dados = await extrairQueryFn<FiscalHealth>(useFiscalHealth())();

    expect(chamadas).toContain('products.not(is_deleted is true)');
    expect(chamadas).toContain('products.or(ncm_code.is.null,ncm_code.eq.)');
    expect(dados.semCodigoTotal).toBe(2);
    expect(dados.semCodigoAtivos).toBe(1);
    expect(dados.estoqueParado).toBe(1000);
    expect(dados.semCodigo[0].fornecedor).toBe('Fornecedor A');
    expect(dados.semCodigo[1].fornecedor).toBeNull();
    expect(dados.produtosTotal).toBe(42);
  });
});
