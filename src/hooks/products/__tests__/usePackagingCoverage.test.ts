import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

interface Chamada {
  view: string;
  columns: string;
  options: unknown;
  filtros: string[];
}

const mocks = vi.hoisted(() => ({
  chamadas: [] as Chamada[],
  respostas: new Map<string, { data: unknown; error: unknown; count: number | null }>(),
}));

function chave(view: string, filtros: string[]): string {
  return `${view}|${filtros.join(';')}`;
}

vi.mock('@/integrations/supabase/client', () => {
  function builder(view: string, columns: string, options: unknown) {
    const filtros: string[] = [];
    const registro: Chamada = { view, columns, options, filtros };
    mocks.chamadas.push(registro);

    const resolver = () => {
      const achado = mocks.respostas.get(chave(view, filtros));
      return Promise.resolve(achado ?? { data: [], error: null, count: 0 });
    };

    const api: Record<string, unknown> = {
      then: (onOk: (v: unknown) => unknown, onErr?: (e: unknown) => unknown) =>
        resolver().then(onOk, onErr),
      maybeSingle: resolver,
    };
    for (const nome of ['eq', 'gt', 'or', 'order', 'limit']) {
      api[nome] = (a: unknown, b?: unknown) => {
        const extra = b === undefined ? '' : `,${JSON.stringify(b)}`;
        filtros.push(`${nome}(${String(a)}${extra})`);
        return api;
      };
    }
    return api;
  }

  return {
    supabase: {
      from: (view: string) => ({
        select: (columns: string, options?: unknown) => builder(view, columns, options),
      }),
    },
  };
});

const { usePackagingCoverage, usePackagingGaps, usePackagingHealth } = await import(
  '@/hooks/products/usePackagingCoverage'
);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const CATALOGO = [
  {
    id: 'emb-1',
    sku: 'CX50PP',
    name: 'Caixa dobrável',
    fornecedor: 'Asia',
    packaging_material: 'papelão',
    internal_height_cm: 10,
    internal_width_cm: 25,
    internal_length_cm: 31,
    weight_g: 180,
    cost_price: 4.5,
    qtd_produtos_compativeis: 1204,
  },
  {
    id: 'emb-2',
    sku: 'CX01PP',
    name: 'Caixa kit escritório',
    fornecedor: null,
    packaging_material: null,
    internal_height_cm: null,
    internal_width_cm: null,
    internal_length_cm: null,
    weight_g: null,
    cost_price: null,
    qtd_produtos_compativeis: null,
  },
];

beforeEach(() => {
  mocks.chamadas = [];
  mocks.respostas = new Map();
});

describe('usePackagingCoverage', () => {
  it('monta a cobertura a partir da view e dos quatro totais', async () => {
    mocks.respostas.set(
      chave('vw_packagings_catalog', [
        'order(qtd_produtos_compativeis,{"ascending":false,"nullsFirst":false})',
      ]),
      { data: CATALOGO, error: null, count: null },
    );
    mocks.respostas.set(chave('vw_products_packaging_info', ['eq(active,true)']), {
      data: null,
      error: null,
      count: 7076,
    });
    mocks.respostas.set(
      chave('vw_products_packaging_info', ['eq(active,true)', 'gt(qtd_compativeis,0)']),
      { data: null, error: null, count: 2004 },
    );
    mocks.respostas.set(
      chave('vw_products_packaging_info', [
        'eq(active,true)',
        'eq(qtd_compativeis,0)',
        'eq(qtd_inclusas,0)',
      ]),
      { data: null, error: null, count: 4210 },
    );
    mocks.respostas.set(
      chave('vw_products_packaging_info', [
        'eq(active,true)',
        'or(height_cm.is.null,width_cm.is.null,length_cm.is.null)',
      ]),
      { data: null, error: null, count: 1950 },
    );

    const { result } = renderHook(() => usePackagingCoverage(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.produtos_ativos).toBe(7076);
    expect(result.current.data?.com_opcao).toBe(2004);
    expect(result.current.data?.sem_opcao).toBe(4210);
    expect(result.current.data?.sem_medida).toBe(1950);
    expect(result.current.data?.embalagens).toHaveLength(2);
    // qtd nula vira 0 em vez de quebrar a coluna
    expect(result.current.data?.embalagens[1].qtd_produtos_compativeis).toBe(0);
    // os totais pedem apenas a contagem, sem trazer linhas
    const contagens = mocks.chamadas.filter((c) => c.view === 'vw_products_packaging_info');
    expect(contagens).toHaveLength(4);
    expect(contagens.every((c) => JSON.stringify(c.options).includes('"head":true'))).toBe(true);
  });

  it('propaga erro de qualquer uma das consultas', async () => {
    mocks.respostas.set(
      chave('vw_packagings_catalog', [
        'order(qtd_produtos_compativeis,{"ascending":false,"nullsFirst":false})',
      ]),
      { data: null, error: { message: 'permission denied for view' }, count: null },
    );
    const { result } = renderHook(() => usePackagingCoverage(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('usePackagingGaps', () => {
  it('filtra produtos ativos sem caixa e limita a 50', async () => {
    const filtros = [
      'eq(active,true)',
      'eq(qtd_compativeis,0)',
      'eq(qtd_inclusas,0)',
      'order(sku,{"nullsFirst":false})',
      'limit(50)',
    ];
    mocks.respostas.set(chave('vw_products_packaging_info', filtros), {
      data: [
        {
          id: 'p-1',
          sku: 'BN10P',
          name: 'Boné com 6 gomos',
          fornecedor: 'Asia',
          dimensoes: null,
          height_cm: null,
          width_cm: null,
          length_cm: null,
          weight_g: 90,
        },
      ],
      error: null,
      count: null,
    });

    const { result } = renderHook(() => usePackagingGaps(''), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0].sku).toBe('BN10P');
  });

  it('aplica a busca por código ou nome quando tem 2+ caracteres', async () => {
    const comBusca = [
      'eq(active,true)',
      'eq(qtd_compativeis,0)',
      'eq(qtd_inclusas,0)',
      'or(sku.ilike.%bone%,name.ilike.%bone%)',
      'order(sku,{"nullsFirst":false})',
      'limit(50)',
    ];
    mocks.respostas.set(chave('vw_products_packaging_info', comBusca), {
      data: [],
      error: null,
      count: null,
    });

    const { result } = renderHook(() => usePackagingGaps('bone'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const chamada = mocks.chamadas.at(-1);
    expect(chamada?.filtros).toContain('or(sku.ilike.%bone%,name.ilike.%bone%)');
  });

  it('ignora busca de 1 caractere', async () => {
    const { result } = renderHook(() => usePackagingGaps('b'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const chamada = mocks.chamadas.at(-1);
    expect(chamada?.filtros.some((f) => f.startsWith('or('))).toBe(false);
  });
});

describe('usePackagingHealth', () => {
  beforeEach(() => {
    mocks.chamadas.length = 0;
    mocks.respostas.clear();
  });

  it('le o snapshot de vw_packaging_health', async () => {
    mocks.respostas.set(chave('vw_packaging_health', []), {
      data: {
        produtos_ativos_total: 8033,
        produtos_com_compat: 2151,
        produtos_sem_compat: 5882,
        cobertura_compat_pct: 26.8,
        compat_total: 10154,
        compat_tight: 1459,
        compat_good: 2197,
        compat_loose: 6038,
        compat_recomendados: 2054,
        compat_recom_pct: 20.2,
        compat_supplier_indicated: 46,
        pip_total: 1316,
        pip_com_material: 1184,
        pip_material_pct: 90,
        pip_dims_internas: 926,
        pip_personalizaveis: 1160,
        areas_gravacao_total: 2617,
        tecnicas_total: 2765,
        pkgs_catalogados: 14,
        pkgs_com_dims_internas: 13,
        packagings_catalog_entries: 14,
        supplier_packagings_entries: 14,
        config_min_gap: '2mm',
        config_tight_max: '5mm',
        config_good_max: '15mm',
        config_max_gap: '50mm',
        snapshot_at: '2026-12-06T09:19:20+00:00',
      },
      error: null,
      count: null,
    });

    const { result } = renderHook(() => usePackagingHealth(), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(mocks.chamadas[0].view).toBe('vw_packaging_health');
    expect(result.current.data?.cobertura_compat_pct).toBeCloseTo(26.8);
    expect(result.current.data?.produtos_sem_compat).toBe(5882);
    expect(result.current.data?.config_max_gap).toBe('50mm');
  });

  it('devolve null quando a view nao traz linha', async () => {
    mocks.respostas.set(chave('vw_packaging_health', []), {
      data: null,
      error: null,
      count: null,
    });
    const { result } = renderHook(() => usePackagingHealth(), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data).toBeNull();
  });

  it('normaliza campo nulo em zero e string vazia', async () => {
    mocks.respostas.set(chave('vw_packaging_health', []), {
      data: { produtos_ativos_total: null, config_min_gap: null },
      error: null,
      count: null,
    });
    const { result } = renderHook(() => usePackagingHealth(), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data?.produtos_ativos_total).toBe(0);
    expect(result.current.data?.config_min_gap).toBe('');
  });

  it('propaga erro de permissao da view', async () => {
    mocks.respostas.set(chave('vw_packaging_health', []), {
      data: null,
      error: { message: 'permission denied for view vw_packaging_health' },
      count: null,
    });
    const { result } = renderHook(() => usePackagingHealth(), { wrapper });
    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
  });
});
