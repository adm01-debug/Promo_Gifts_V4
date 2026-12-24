/**
 * Testes do RestockForecastPanel.
 *
 * As linhas e os totais abaixo são o payload real de produção
 * (`public.vw_product_availability`, projeto doufsxqlfjyuvxuezpln,
 * leitura de 2026-12-07): 16.051 variantes com estoque, 4.479 zeradas sem
 * nenhuma previsão, 440 zeradas com remessa programada e 757 que ainda têm
 * estoque mas já têm reposição a caminho.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import {
  RestockForecastPanel,
  classificarJanela,
  diasAte,
  resumirReposicao,
} from '../RestockForecastPanel';
import type { RestockForecastRow } from '@/hooks/stock/useRestockForecast';

const mockUseRestockForecast = vi.fn();
vi.mock('@/hooks/stock/useRestockForecast', () => ({
  useRestockForecast: () => mockUseRestockForecast(),
}));

const LINHAS: RestockForecastRow[] = [
  {
    variant_id: '11111111-1111-4111-8111-111111111111',
    product_id: '21111111-1111-4111-8111-111111111111',
    sku: '93493-10.1',
    stock_quantity: 0,
    next_quantity_1: 10000,
    next_date_1: '2026-12-10',
    next_quantity_2: 15000,
    next_date_2: '2027-05-15',
    next_quantity_3: null,
    next_date_3: null,
    availability_status: 'out_of_stock_with_restock',
    has_incoming_stock: true,
    has_upcoming_restock: true,
    last_sync_at: '2026-12-06 00:01:05.845541+00',
  },
  {
    variant_id: '22222222-2222-4222-8222-222222222222',
    product_id: '22222222-2222-4222-8222-aaaaaaaaaaaa',
    sku: '91796-1.5',
    stock_quantity: 0,
    next_quantity_1: 30000,
    next_date_1: '2026-12-10',
    next_quantity_2: null,
    next_date_2: null,
    next_quantity_3: null,
    next_date_3: null,
    availability_status: 'out_of_stock_with_restock',
    has_incoming_stock: true,
    has_upcoming_restock: true,
    last_sync_at: '2026-12-06 00:01:05.845541+00',
  },
  {
    variant_id: '33333333-3333-4333-8333-333333333333',
    product_id: '33333333-3333-4333-8333-aaaaaaaaaaaa',
    sku: '22900-7.1',
    stock_quantity: 0,
    next_quantity_1: 20000,
    next_date_1: '2027-05-24',
    next_quantity_2: null,
    next_date_2: null,
    next_quantity_3: null,
    next_date_3: null,
    availability_status: 'out_of_stock_with_restock',
    has_incoming_stock: true,
    has_upcoming_restock: true,
    last_sync_at: '2026-12-06 00:01:05.845541+00',
  },
];

function estado(overrides: Record<string, unknown> = {}) {
  return {
    rows: LINHAS,
    emEstoque: 16051,
    zeradasSemPrevisao: 4479,
    zeradasComReposicao: LINHAS.length,
    emEstoqueComReposicao: 757,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    truncada: false,
    ...overrides,
  };
}

describe('diasAte / classificarJanela', () => {
  it('conta os dias corridos até a remessa', () => {
    expect(diasAte('2026-12-10', '2026-12-07')).toBe(3);
    expect(diasAte('2026-12-01', '2026-12-07')).toBe(-6);
    expect(diasAte(null, '2026-12-07')).toBeNull();
  });

  it('classifica a janela de chegada pela distância em dias', () => {
    expect(classificarJanela('2026-12-01', '2026-12-07')).toBe('vencida');
    expect(classificarJanela('2026-12-10', '2026-12-07')).toBe('ate7');
    expect(classificarJanela('2026-12-30', '2026-12-07')).toBe('ate30');
    expect(classificarJanela('2027-02-15', '2026-12-07')).toBe('ate90');
    expect(classificarJanela('2027-05-24', '2026-12-07')).toBe('depois');
    expect(classificarJanela(null, '2026-12-07')).toBe('sem_data');
  });
});

describe('resumirReposicao', () => {
  it('soma a quantidade da primeira remessa e agrupa por janela', () => {
    const resumo = resumirReposicao(LINHAS, '2026-12-07');
    expect(resumo.quantidadePrevista).toBe(60000);
    expect(resumo.janelas.ate7).toBe(2);
    expect(resumo.janelas.depois).toBe(1);
    expect(resumo.janelas.vencida).toBe(0);
    expect(resumo.proximaData).toBe('2026-12-10');
  });

  it('não quebra com lista vazia', () => {
    const resumo = resumirReposicao([], '2026-12-07');
    expect(resumo.quantidadePrevista).toBe(0);
    expect(resumo.proximaData).toBeNull();
  });
});

describe('RestockForecastPanel', () => {
  beforeEach(() => {
    mockUseRestockForecast.mockReset();
  });

  it('mostra os quatro totais de produção', () => {
    mockUseRestockForecast.mockReturnValue(estado());
    render(<RestockForecastPanel />);
    expect(screen.getByTestId('restock-em-estoque')).toHaveTextContent('16.051');
    expect(screen.getByTestId('restock-sem-previsao')).toHaveTextContent('4.479');
    expect(screen.getByTestId('restock-com-reposicao')).toHaveTextContent('3');
    expect(screen.getByTestId('restock-em-estoque-com-reposicao')).toHaveTextContent('757');
  });

  it('alerta quando há variantes zeradas sem nenhuma remessa programada', () => {
    mockUseRestockForecast.mockReturnValue(estado());
    expect(
      render(<RestockForecastPanel />).getByTestId('restock-alerta-sem-previsao'),
    ).toHaveTextContent('4.479');
  });

  it('esconde o alerta quando não há ruptura sem previsão', () => {
    mockUseRestockForecast.mockReturnValue(estado({ zeradasSemPrevisao: 0 }));
    render(<RestockForecastPanel />);
    expect(screen.queryByTestId('restock-alerta-sem-previsao')).toBeNull();
  });

  it('lista as variantes com SKU, quantidade e data da remessa', () => {
    mockUseRestockForecast.mockReturnValue(estado());
    render(<RestockForecastPanel />);
    const tabela = screen.getByTestId('restock-rows');
    expect(within(tabela).getByText('93493-10.1')).toBeInTheDocument();
    expect(within(tabela).getByText('10.000')).toBeInTheDocument();
    expect(within(tabela).getAllByText(/10\/12\/2026/).length).toBeGreaterThan(0);
    expect(within(tabela).getByText('15.000 · 15/05/2027')).toBeInTheDocument();
  });

  it('filtra por SKU', () => {
    mockUseRestockForecast.mockReturnValue(estado());
    render(<RestockForecastPanel />);
    fireEvent.change(screen.getByTestId('restock-busca'), { target: { value: '91796' } });
    const tabela = screen.getByTestId('restock-rows');
    expect(within(tabela).getByText('91796-1.5')).toBeInTheDocument();
    expect(within(tabela).queryByText('93493-10.1')).toBeNull();
  });

  it('avisa quando o filtro não devolve nada', () => {
    mockUseRestockForecast.mockReturnValue(estado());
    render(<RestockForecastPanel />);
    fireEvent.change(screen.getByTestId('restock-busca'), { target: { value: 'nao-existe' } });
    expect(screen.getByTestId('restock-sem-resultado')).toBeInTheDocument();
  });

  it('mostra erro com botão de tentar de novo', () => {
    const refetch = vi.fn();
    mockUseRestockForecast.mockReturnValue(
      estado({ error: new Error('permission denied'), refetch }),
    );
    render(<RestockForecastPanel />);
    fireEvent.click(screen.getByTestId('restock-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mockUseRestockForecast.mockReturnValue(estado({ isLoading: true }));
    render(<RestockForecastPanel />);
    expect(screen.getByTestId('restock-loading')).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há disponibilidade sincronizada', () => {
    mockUseRestockForecast.mockReturnValue(
      estado({ rows: [], emEstoque: 0, zeradasSemPrevisao: 0, zeradasComReposicao: 0 }),
    );
    render(<RestockForecastPanel />);
    expect(screen.getByTestId('restock-empty')).toBeInTheDocument();
  });

  it('avisa quando a lista foi cortada no limite', () => {
    mockUseRestockForecast.mockReturnValue(estado({ truncada: true }));
    render(<RestockForecastPanel />);
    expect(screen.getByTestId('restock-truncada')).toBeInTheDocument();
  });
});
