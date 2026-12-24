import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type * as NoveltiesNS from '@/hooks/admin/useNoveltiesPipeline';
import AdminNovidadesPipelinePage from '../AdminNovidadesPipelinePage';

type NoveltiesModule = typeof NoveltiesNS;
type NoveltyRow = NoveltiesNS.NoveltyRow;
type NoveltyStats = NoveltiesNS.NoveltyStats;

const listaState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const statsState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const fontesState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const saudeState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const listaSpy = vi.fn();
const mutateSpy = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/admin/useNoveltiesPipeline', async (importOriginal) => {
  const actual = await importOriginal<NoveltiesModule>();
  return {
    ...actual,
    useNoveltiesPipeline: (filters: unknown) => {
      listaSpy(filters);
      return listaState;
    },
    useNoveltiesStats: () => statsState,
    useNoveltiesBySource: () => fontesState,
    useNoveltyHealth: () => saudeState,
    useNoveltySetFlags: () => ({ mutate: mutateSpy, isPending: false }),
  };
});

function novidade(over: Partial<NoveltyRow> = {}): NoveltyRow {
  return {
    noveltyId: 'n1',
    productId: 'p1',
    productName: 'Caneca térmica 500ml',
    productSku: 'SKU-1',
    supplierCode: 'XBZ',
    supplierProductCode: 'X-900',
    source: 'XBZ',
    detectedAt: '2026-12-01T00:00:00Z',
    expiresAt: '2026-12-20T00:00:00Z',
    daysRemaining: 14,
    isActive: true,
    isHighlighted: false,
    notes: null,
    primaryImageUrl: null,
    salePrice: 49.9,
    stockQuantity: 12,
    totalCount: 1,
    ...over,
  };
}

function stats(over: Partial<NoveltyStats> = {}): NoveltyStats {
  return {
    total: 2338,
    vigentes: 267,
    destaquesVigentes: 0,
    destaquesQualquer: 4,
    expirando7d: 25,
    inativas: 2071,
    semImagem: 3,
    semPreco: 7,
    ...over,
  };
}

beforeEach(() => {
  listaState.data = undefined;
  listaState.isLoading = false;
  listaState.error = null;
  statsState.data = undefined;
  statsState.isLoading = false;
  statsState.error = null;
  fontesState.data = undefined;
  saudeState.data = undefined;
  listaSpy.mockReset();
  mutateSpy.mockReset();
});

describe('AdminNovidadesPipelinePage', () => {
  it('mostra o titulo da tela', () => {
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getByTestId('page-title-novidades-pipeline')).toBeInTheDocument();
  });

  it('abre no filtro de vigentes', () => {
    render(<AdminNovidadesPipelinePage />);
    expect(listaSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'vigentes', page: 0, source: null, search: null }),
    );
  });

  it('mostra os contadores reais da esteira', () => {
    statsState.data = stats();
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getByTestId('kpi-vigentes')).toHaveTextContent('267');
    expect(screen.getByTestId('kpi-destaques')).toHaveTextContent('0');
    expect(screen.getByTestId('kpi-expirando')).toHaveTextContent('25');
    expect(screen.getByTestId('kpi-problema')).toHaveTextContent('10');
  });

  it('avisa que a faixa de destaques da home esta vazia quando nao ha destaque vigente', () => {
    statsState.data = stats({ destaquesVigentes: 0 });
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getByTestId('aviso-sem-destaque')).toBeInTheDocument();
  });

  it('nao avisa quando ja existe destaque no ar', () => {
    statsState.data = stats({ destaquesVigentes: 3 });
    render(<AdminNovidadesPipelinePage />);
    expect(screen.queryByTestId('aviso-sem-destaque')).not.toBeInTheDocument();
  });

  it('lista as novidades com SKU e preco', () => {
    listaState.data = [novidade()];
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getAllByTestId('novelty-row')).toHaveLength(1);
    expect(screen.getByText(/Caneca térmica 500ml/)).toBeInTheDocument();
    expect(screen.getByText(/SKU-1/)).toBeInTheDocument();
  });

  it('liga o destaque pela RPC de escrita', () => {
    listaState.data = [novidade()];
    render(<AdminNovidadesPipelinePage />);
    fireEvent.click(screen.getByTestId('btn-destaque'));
    expect(mutateSpy).toHaveBeenCalledWith({ noveltyId: 'n1', isHighlighted: true });
  });

  it('tira do ar invertendo is_active', () => {
    listaState.data = [novidade({ isActive: true })];
    render(<AdminNovidadesPipelinePage />);
    fireEvent.click(screen.getByTestId('btn-vigencia'));
    expect(mutateSpy).toHaveBeenCalledWith({ noveltyId: 'n1', isActive: false });
  });

  it('troca o filtro e volta para a primeira pagina', () => {
    render(<AdminNovidadesPipelinePage />);
    fireEvent.click(screen.getByTestId('filtro-inativas'));
    expect(listaSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'inativas', page: 0 }),
    );
  });

  it('aplica a busca somente ao confirmar', () => {
    render(<AdminNovidadesPipelinePage />);
    fireEvent.change(screen.getByTestId('busca-novidade'), { target: { value: 'caneca' } });
    expect(listaSpy).toHaveBeenLastCalledWith(expect.objectContaining({ search: null }));
    fireEvent.click(screen.getByText('Buscar'));
    expect(listaSpy).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'caneca' }));
  });

  it('mostra as fontes que pararam de entregar', () => {
    fontesState.data = [
      {
        source: 'SPOT',
        total: 177,
        vigentes: 0,
        ultimaDeteccao: '2026-06-12T00:00:00Z',
        diasSemNovidade: 177,
      },
      {
        source: 'XBZ',
        total: 900,
        vigentes: 200,
        ultimaDeteccao: '2026-12-05T00:00:00Z',
        diasSemNovidade: 1,
      },
    ];
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getAllByTestId('fonte-parada')).toHaveLength(1);
    expect(screen.getByText(/177 dias sem novidade/)).toBeInTheDocument();
  });

  it('mostra vitrine x esteira quando a saude carrega', () => {
    saudeState.data = {
      frontendBadgeCount: 300,
      dbPipelineCount: 267,
      diff: 33,
      totalRaw: 2338,
      stockout: 5,
      priceZero: 7,
      noImage: 3,
      anonTruncate: 0,
      authTruncate: 0,
      checkedAt: '2026-12-06T00:00:00Z',
    };
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getByTestId('bloco-saude')).toHaveTextContent('300');
    expect(screen.getByTestId('bloco-saude')).toHaveTextContent('267');
  });

  it('mostra erro de acesso quando a RPC recusa', () => {
    listaState.error = { message: 'acesso restrito a administradores' };
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getByTestId('erro-lista')).toBeInTheDocument();
  });

  it('mostra lista vazia quando o filtro nao traz nada', () => {
    listaState.data = [];
    render(<AdminNovidadesPipelinePage />);
    expect(screen.getByTestId('lista-vazia')).toBeInTheDocument();
  });
});
