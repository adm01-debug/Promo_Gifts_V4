import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import type * as CoberturaModule from '@/hooks/products/useDeparaCobertura';

const mocks = vi.hoisted(() => ({
  cobertura: {
    isLoading: false,
    error: null as Error | null,
    data: null as unknown,
  },
  codigos: {
    isLoading: false,
    error: null as Error | null,
    data: null as unknown,
  },
  coberturaCalls: [] as number[],
  codigosCalls: [] as unknown[][],
  rpc: vi.fn(),
}));

vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: mocks.rpc }));

vi.mock('@/hooks/products/useDeparaCobertura', async (importOriginal) => {
  const real = await importOriginal<typeof CoberturaModule>();
  return {
    ...real,
    useDeparaCobertura: (dias: number) => {
      mocks.coberturaCalls.push(dias);
      return { ...mocks.cobertura, refetch: vi.fn() };
    },
    useCodigosSemMapeamento: (...args: unknown[]) => {
      mocks.codigosCalls.push(args);
      return { ...mocks.codigos, refetch: vi.fn() };
    },
  };
});

const { DeparaCoberturaPanel } =
  await import('@/components/admin/categoria-revisar/DeparaCoberturaPanel');
const real = await vi.importActual<typeof CoberturaModule>('@/hooks/products/useDeparaCobertura');

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const renderPanel = () => render(createElement(DeparaCoberturaPanel), { wrapper });

const XBZ = {
  supplierId: 's-xbz',
  supplierName: 'XBZ Brindes',
  novos: 77,
  novosFinal: 75,
  novosMae: 2,
  novosSem: 0,
  ativosMae: 24,
  codigosSemMapeamento: 392,
  produtosComCodigoSemMapeamento: 5738,
};
const SPOT = {
  supplierId: 's-spot',
  supplierName: 'Spot | Stricker',
  novos: 0,
  novosFinal: 0,
  novosMae: 0,
  novosSem: 0,
  ativosMae: 1,
  codigosSemMapeamento: 0,
  produtosComCodigoSemMapeamento: 0,
};

beforeEach(() => {
  mocks.cobertura = { isLoading: false, error: null, data: [XBZ, SPOT] };
  mocks.codigos = {
    isLoading: false,
    error: null,
    data: [
      { codigo: '/brindes/Canetas/Carga-Azul', nome: null, motivo: 'sem_cadastro', produtos: 273 },
      { codigo: '600', nome: 'Squeezes', motivo: 'sem_destino', produtos: 1 },
    ],
  };
  mocks.coberturaCalls = [];
  mocks.codigosCalls = [];
  mocks.rpc.mockReset();
});

describe('percentFinal', () => {
  it('arredonda a fatia de novos em subcategoria final e devolve null sem novos', () => {
    expect(real.percentFinal({ novos: 77, novosFinal: 75 })).toBe(97);
    expect(real.percentFinal({ novos: 0, novosFinal: 0 })).toBeNull();
  });
});

describe('useDeparaCobertura / useCodigosSemMapeamento', () => {
  it('chama as RPCs da migration 20261208233000 e converte os números', async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: [
        {
          fornecedor_id: 's-xbz',
          fornecedor: 'XBZ Brindes',
          novos: '77',
          novos_subcategoria_final: '75',
          novos_categoria_mae: '2',
          novos_sem_categoria: '0',
          ativos_categoria_mae: '24',
          codigos_sem_mapeamento: '392',
          produtos_com_codigo_sem_mapeamento: '5738',
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => real.useDeparaCobertura(30), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.rpc).toHaveBeenCalledWith('fn_depara_cobertura', { p_dias: 30 });
    expect(result.current.data).toEqual([XBZ]);

    mocks.rpc.mockResolvedValueOnce({
      data: [{ codigo: '999', nome_codigo: null, motivo: 'sem_cadastro', produtos: '2' }],
      error: null,
    });
    const codigos = renderHook(() => real.useCodigosSemMapeamento(7, 's-asia', true), { wrapper });
    await waitFor(() => expect(codigos.result.current.isSuccess).toBe(true));
    expect(mocks.rpc).toHaveBeenLastCalledWith('fn_depara_codigos_sem_mapeamento', {
      p_dias: 7,
      p_fornecedor: 's-asia',
    });
    expect(codigos.result.current.data).toEqual([
      { codigo: '999', nome: null, motivo: 'sem_cadastro', produtos: 2 },
    ]);
  });

  it('propaga o erro da RPC (ex.: 42501 para quem não é admin)', async () => {
    // o hook tenta de novo uma vez (retry: 1): o erro vale para as duas chamadas
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('Acesso negado') });
    const { result } = renderHook(() => real.useDeparaCobertura(30), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 4000 });
    expect(result.current.error?.message).toBe('Acesso negado');
  });

  it('não busca os códigos enquanto a lista está fechada', () => {
    renderHook(() => real.useCodigosSemMapeamento(30, 's-xbz', false), { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe('DeparaCoberturaPanel', () => {
  it('mostra um cartão por fornecedor com a % de novos em subcategoria final', () => {
    renderPanel();
    expect(mocks.coberturaCalls.at(-1)).toBe(30);
    const cards = screen.getAllByTestId('cobertura-card');
    expect(cards).toHaveLength(2);

    const xbz = within(cards[0]);
    expect(xbz.getByTestId('cobertura-fornecedor')).toHaveTextContent('XBZ Brindes');
    expect(xbz.getByTestId('cobertura-pct')).toHaveTextContent('97%');
    expect(xbz.getByText(/dos 77 produtos novos chegaram em/)).toBeInTheDocument();
    expect(xbz.getByTestId('cobertura-novos-detalhe')).toHaveTextContent(
      '2 novos em categoria-mãe · 0 novos sem categoria',
    );
    expect(xbz.getByTestId('cobertura-ativos-mae')).toHaveTextContent(
      '24 produtos ativos parados em categoria-mãe',
    );

    const spot = within(cards[1]);
    expect(spot.getByTestId('cobertura-sem-novos')).toHaveTextContent(
      'Nenhum produto novo no período.',
    );
    expect(spot.getByTestId('cobertura-ativos-mae')).toHaveTextContent(
      '1 produto ativo parado em categoria-mãe',
    );
    expect(spot.getByTestId('cobertura-codigos-ok')).toBeInTheDocument();
    expect(spot.queryByTestId('cobertura-codigos-toggle')).not.toBeInTheDocument();
  });

  it('abre a lista de códigos sem mapeamento só quando pedida', async () => {
    const user = userEvent.setup();
    renderPanel();
    expect(screen.queryByTestId('codigos-list')).not.toBeInTheDocument();
    expect(mocks.codigosCalls).toHaveLength(0);

    const toggle = screen.getByTestId('cobertura-codigos-toggle');
    expect(toggle).toHaveTextContent('392 códigos do fornecedor sem mapeamento');
    await user.click(toggle);

    expect(mocks.codigosCalls.at(-1)).toEqual([30, 's-xbz', true]);
    const itens = await screen.findAllByTestId('codigo-item');
    expect(itens).toHaveLength(2);
    expect(itens[0]).toHaveTextContent('/brindes/Canetas/Carga-Azul');
    expect(itens[0]).toHaveTextContent('Não cadastrado');
    expect(itens[0]).toHaveTextContent('273 produtos');
    expect(itens[1]).toHaveTextContent('Squeezes');
    expect(itens[1]).toHaveTextContent('Sem destino');
    expect(itens[1]).toHaveTextContent('1 produto');
  });

  it('lista de códigos tem estados de carregando, erro e vazio', async () => {
    const user = userEvent.setup();
    mocks.codigos = { isLoading: true, error: null, data: null };
    const { unmount } = renderPanel();
    await user.click(screen.getByTestId('cobertura-codigos-toggle'));
    expect(screen.getByTestId('codigos-loading')).toBeInTheDocument();
    unmount();

    mocks.codigos = { isLoading: false, error: new Error('falhou'), data: null };
    const segundo = renderPanel();
    await user.click(screen.getByTestId('cobertura-codigos-toggle'));
    expect(screen.getByTestId('codigos-error')).toHaveTextContent(
      'Não foi possível carregar os códigos.',
    );
    segundo.unmount();

    mocks.codigos = { isLoading: false, error: null, data: [] };
    renderPanel();
    await user.click(screen.getByTestId('cobertura-codigos-toggle'));
    expect(screen.getByTestId('codigos-empty')).toHaveTextContent(
      'Nenhum código sem mapeamento no período.',
    );
  });

  it('mostra carregando, erro e vazio do painel', () => {
    mocks.cobertura = { isLoading: true, error: null, data: null };
    const { unmount } = renderPanel();
    expect(screen.getByTestId('cobertura-loading')).toBeInTheDocument();
    unmount();

    mocks.cobertura = {
      isLoading: false,
      error: new Error(
        'Acesso negado: só administradores veem a cobertura do de-para de categoria.',
      ),
      data: null,
    };
    const segundo = renderPanel();
    expect(screen.getByTestId('cobertura-error')).toHaveTextContent(
      'Não foi possível carregar a cobertura do de-para.',
    );
    expect(screen.getByText(/Acesso negado/)).toBeInTheDocument();
    segundo.unmount();

    mocks.cobertura = { isLoading: false, error: null, data: [] };
    renderPanel();
    expect(screen.getByTestId('cobertura-empty')).toHaveTextContent('nos últimos 30 dias');
  });
});
