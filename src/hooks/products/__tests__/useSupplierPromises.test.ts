/**
 * Contrato de leitura de `supplier_replenishment_events` e da agregação que a
 * tela /admin/promessas-fornecedor exibe.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

interface Resposta {
  data: unknown[] | null;
  error: unknown;
  count?: number | null;
}

const chamadas: string[] = [];
const paginasPorChave = new Map<string, unknown[][]>();
const indicePorChave = new Map<string, number>();
const contagens = new Map<string, number>();

function criarChain(tabela: string) {
  const filtros: string[] = [];
  let soContagem = false;
  const chain = {
    select(colunas: string, opts?: { count?: string; head?: boolean }) {
      if (opts?.head) {
        soContagem = true;
        chamadas.push(`${tabela}.count`);
      } else {
        chamadas.push(`${tabela}.select(${colunas})`);
      }
      return chain;
    },
    eq(coluna: string, valor: unknown) {
      filtros.push(`${coluna}=${String(valor)}`);
      chamadas.push(`${tabela}.eq(${coluna}=${String(valor)})`);
      return chain;
    },
    gte(coluna: string, valor: unknown) {
      filtros.push(`${coluna}>=${String(valor)}`);
      chamadas.push(`${tabela}.gte(${coluna}=${String(valor)})`);
      return chain;
    },
    lte(coluna: string, valor: unknown) {
      filtros.push(`${coluna}<=${String(valor)}`);
      chamadas.push(`${tabela}.lte(${coluna}=${String(valor)})`);
      return chain;
    },
    gt(coluna: string, valor: unknown) {
      filtros.push(`${coluna}>${String(valor)}`);
      chamadas.push(`${tabela}.gt(${coluna}=${String(valor)})`);
      return chain;
    },
    lt(coluna: string, valor: unknown) {
      filtros.push(`${coluna}<${String(valor)}`);
      chamadas.push(`${tabela}.lt(${coluna}=${String(valor)})`);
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
    range(de: number, ate: number) {
      chamadas.push(`${tabela}.range(${de}-${ate})`);
      return chain;
    },
    then(resolve: (r: Resposta) => unknown) {
      if (soContagem) {
        const chave = `${tabela}#${filtros.join('&')}`;
        return Promise.resolve(
          resolve({ data: null, error: null, count: contagens.get(chave) ?? 0 }),
        );
      }
      const chave = `${tabela}#${filtros.join('&')}`;
      // A consulta real carrega filtros de data que o teste não fixa: casa pela
      // chave registrada mais longa que seja prefixo da chave real.
      const candidatas = [...paginasPorChave.keys()]
        .filter((k) => chave.startsWith(k) || k === tabela)
        .sort((a, b) => b.length - a.length);
      const usada = candidatas[0] ?? tabela;
      const i = indicePorChave.get(usada) ?? 0;
      indicePorChave.set(usada, i + 1);
      const pagina = (paginasPorChave.get(usada) ?? [])[i] ?? [];
      return Promise.resolve(resolve({ data: pagina, error: null }));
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
  agregarHistorico,
  chaveSlot,
  diaIso,
  useSupplierPromises,
  type SupplierPromises,
} from '../useSupplierPromises';

beforeEach(() => {
  chamadas.length = 0;
  paginasPorChave.clear();
  indicePorChave.clear();
  contagens.clear();
});

function extrairQueryFn<R>(resultado: unknown): () => Promise<R> {
  const opts = resultado as { queryFn?: () => Promise<R> };
  if (typeof opts.queryFn !== 'function') throw new Error('queryFn ausente');
  return opts.queryFn;
}

describe('diaIso', () => {
  it('desloca em dias sem depender do fuso do navegador', () => {
    const base = new Date('2026-12-06T23:30:00Z');
    expect(diaIso(base, 0)).toBe('2026-12-06');
    expect(diaIso(base, 14)).toBe('2026-12-20');
    expect(diaIso(base, -7)).toBe('2026-11-29');
  });

  it('atravessa a virada de mês e de ano', () => {
    expect(diaIso(new Date('2026-12-28T00:00:00Z'), 14)).toBe('2027-01-11');
  });
});

describe('chaveSlot', () => {
  it('separa posições diferentes do mesmo item', () => {
    expect(chaveSlot('a', 1)).not.toBe(chaveSlot('a', 2));
  });
});

describe('agregarHistorico', () => {
  it('conta cada troca de data e guarda a primeira prometida', () => {
    const mapa = agregarHistorico([
      { source_id: 's1', slot: 1, promised_date: '2026-09-25' },
      { source_id: 's1', slot: 1, promised_date: '2026-08-15' },
      { source_id: 's1', slot: 1, promised_date: '2026-11-10' },
      { source_id: 's1', slot: 2, promised_date: '2026-10-01' },
    ]);
    expect(mapa.get('s1#1')).toEqual({ remarcacoes: 3, primeira: '2026-08-15' });
    expect(mapa.get('s1#2')).toEqual({ remarcacoes: 1, primeira: '2026-10-01' });
  });

  it('não mistura posições nem itens', () => {
    const mapa = agregarHistorico([
      { source_id: 's1', slot: 1, promised_date: '2026-09-25' },
      { source_id: 's2', slot: 1, promised_date: '2026-09-25' },
    ]);
    expect(mapa.size).toBe(2);
    expect(mapa.get('s1#1')?.remarcacoes).toBe(1);
  });
});

describe('useSupplierPromises', () => {
  function cenario() {
    paginasPorChave.set('supplier_replenishment_events#resolution=pending', [
      [
        {
          id: 'e1',
          source_id: 's1',
          supplier_id: 'f1',
          variant_id: 'v1',
          slot: 1,
          promised_date: '2026-12-10',
          promised_quantity: 10000,
        },
        {
          id: 'e2',
          source_id: 's2',
          supplier_id: 'f1',
          variant_id: 'v2',
          slot: 1,
          promised_date: '2026-12-12',
          promised_quantity: 500,
        },
      ],
    ]);
    paginasPorChave.set('supplier_replenishment_events#resolution=superseded', [
      [
        { source_id: 's1', slot: 1, promised_date: '2026-08-15' },
        { source_id: 's1', slot: 1, promised_date: '2026-09-25' },
      ],
    ]);
    paginasPorChave.set('variant_supplier_sources', [
      [
        { id: 's1', quantity: 7300, last_synced_at: '2026-12-06T05:40:00Z' },
        { id: 's2', quantity: 0, last_synced_at: '2026-12-05T05:40:00Z' },
      ],
    ]);
    paginasPorChave.set('product_variants', [
      [
        { id: 'v1', name: 'CADERNO A5 | VERMELHO', product_id: 'p1' },
        { id: 'v2', name: 'ROLLER | AZUL', product_id: 'p2' },
      ],
    ]);
    paginasPorChave.set('v_suppliers_public', [[{ id: 'f1', name: 'Spot | Stricker' }]]);
    paginasPorChave.set('products', [
      [
        { id: 'p1', name: 'Caderno A5', is_active: true, stock_quantity: 71156 },
        { id: 'p2', name: 'Roller em metal', is_active: true, stock_quantity: 0 },
      ],
    ]);
    contagens.set('supplier_replenishment_events#', 25043);
    contagens.set('supplier_replenishment_events#resolution=superseded', 17166);
    contagens.set('supplier_replenishment_events#resolution=fulfilled', 1824);
    contagens.set('supplier_replenishment_events#resolution=fulfilled&delay_days<0', 1544);
  }

  it('filtra pendentes na janela antes de ordenar e paginar', async () => {
    cenario();
    await extrairQueryFn<SupplierPromises>(useSupplierPromises())();
    const i = chamadas.indexOf('supplier_replenishment_events.eq(resolution=pending)');
    const j = chamadas.indexOf('supplier_replenishment_events.range(0-999)');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(j).toBeGreaterThan(i);
    expect(chamadas).toContain('supplier_replenishment_events.eq(resolution=superseded)');
  });

  it('conta remarcações e guarda a data que prometeram primeiro', async () => {
    cenario();
    const dados = await extrairQueryFn<SupplierPromises>(useSupplierPromises())();
    const primeira = dados.promessas.find((p) => p.id === 'e1');
    expect(primeira?.remarcacoes).toBe(2);
    expect(primeira?.primeiraPrometida).toBe('2026-08-15');
    expect(dados.jaRemarcadas).toBe(1);
    expect(dados.piorCasoRemarcacoes).toBe(2);
    expect(dados.primeiraPromessaMaisAntiga).toBe('2026-08-15');
  });

  it('marca sem saída só quando falta estoque nos dois lados', async () => {
    cenario();
    const dados = await extrairQueryFn<SupplierPromises>(useSupplierPromises())();
    // e1: fornecedor 7300, nosso 71156 -> tem saída.
    expect(dados.promessas.find((p) => p.id === 'e1')?.semSaida).toBe(false);
    // e2: fornecedor 0 e nosso 0 -> sem saída.
    expect(dados.promessas.find((p) => p.id === 'e2')?.semSaida).toBe(true);
    expect(dados.semSaida).toBe(1);
  });

  it('usa contadores para o que passa do teto de leitura', async () => {
    cenario();
    const dados = await extrairQueryFn<SupplierPromises>(useSupplierPromises())();
    expect(chamadas.filter((c) => c === 'supplier_replenishment_events.count').length).toBe(6);
    expect(dados.anunciosTotal).toBe(25043);
    expect(dados.anunciosTrocados).toBe(17166);
    expect(dados.chegadasRegistradas).toBe(1824);
    expect(dados.chegadasCreditadasAntesDaData).toBe(1544);
  });

  it('resolve nome de fornecedor pela view, não pela tabela sem permissão', async () => {
    cenario();
    const dados = await extrairQueryFn<SupplierPromises>(useSupplierPromises())();
    expect(dados.promessas[0].fornecedor).toBe('Spot | Stricker');
    expect(chamadas.some((c) => c.startsWith('suppliers.'))).toBe(false);
    expect(chamadas).toContain('v_suppliers_public.select(id, name)');
  });

  it('não quebra quando não há promessa aberta', async () => {
    contagens.set('supplier_replenishment_events#', 25043);
    const dados = await extrairQueryFn<SupplierPromises>(useSupplierPromises())();
    expect(dados.promessas).toEqual([]);
    expect(dados.abertasNaJanela).toBe(0);
    expect(dados.mediaRemarcacoes).toBe(0);
    expect(chamadas.some((c) => c.startsWith('variant_supplier_sources.'))).toBe(false);
  });
});
