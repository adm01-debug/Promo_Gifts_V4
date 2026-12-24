import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type * as SeoModuleNS from '@/hooks/admin/useSeoCatalog';
import AdminSeoCatalogoPage from '../AdminSeoCatalogoPage';

type SeoModule = typeof SeoModuleNS;
type SeoProductRow = SeoModuleNS.SeoProductRow;

const dashboardState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const produtosState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const mutate = vi.fn();
const useSeoProductsSpy = vi.fn();

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/admin/useSeoCatalog', async (importOriginal) => {
  const actual = await importOriginal<SeoModule>();
  return {
    ...actual,
    useSeoDashboard: () => dashboardState,
    useSeoProducts: (filters: unknown) => {
      useSeoProductsSpy(filters);
      return produtosState;
    },
    useSeoRecalc: () => ({ mutate, isPending: false }),
  };
});

function produto(over: Partial<SeoProductRow> = {}): SeoProductRow {
  return {
    id: 'p1',
    name: 'Caneta metal',
    sku: 'CM-1',
    slug: 'caneta-metal',
    supplierName: 'Só Marcas',
    seoScore: 30,
    seoStatus: '🔴 Ruim',
    statusCode: 'ruim',
    hasMetaTitle: false,
    hasMetaDescription: false,
    hasGoodDescription: false,
    hasSchemaJson: false,
    metaTitleLength: 0,
    metaDescriptionLength: 0,
    descriptionLength: 10,
    imageCount: 0,
    imagesWithAlt: 0,
    lastAuditAt: null,
    totalCount: 779,
    ...over,
  };
}

function montar() {
  return render(
    <MemoryRouter>
      <AdminSeoCatalogoPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  dashboardState.data = undefined;
  dashboardState.isLoading = false;
  dashboardState.error = null;
  produtosState.data = undefined;
  produtosState.isLoading = false;
  produtosState.error = null;
  mutate.mockReset();
  useSeoProductsSpy.mockReset();
});

describe('AdminSeoCatalogoPage', () => {
  it('mostra o titulo da tela', () => {
    produtosState.data = [];
    montar();
    expect(screen.getByTestId('page-title-seo-catalogo')).toHaveTextContent('SEO do catálogo');
  });

  it('abre no filtro Ruim, que e o que exige acao', () => {
    produtosState.data = [];
    montar();
    expect(useSeoProductsSpy).toHaveBeenCalledWith({ status: 'ruim', search: '', page: 0 });
  });

  it('mostra a nota media e os percentuais do painel', () => {
    dashboardState.data = [
      {
        entidade: 'produtos',
        total: 8047,
        pctSlug: 100,
        pctMetaTitle: 96.4,
        pctMetaDescription: 96.4,
        pctAiTitle: 0,
        pctAiSummary: 88.1,
        pctSchemaJson: 0,
        scoreMedio: 82.35,
        distribuicao: '',
      },
    ];
    produtosState.data = [produto()];
    montar();
    // 82.35.toFixed(1) === '82.3' (ponto flutuante); 1 decimal basta para a leitura do dono
    expect(screen.getByTestId('kpi-score-medio')).toHaveTextContent('82.3');
    expect(screen.getByTestId('kpi-pct-meta-title')).toHaveTextContent('96.4%');
    expect(screen.getByTestId('kpi-pct-schema')).toHaveTextContent('0%');
  });

  it('usa o total_count da RPC no contador, nao o tamanho da pagina', () => {
    produtosState.data = [produto()];
    montar();
    expect(screen.getByTestId('kpi-total')).toHaveTextContent('779');
  });

  it('lista um cartao por produto e o que falta nele', () => {
    produtosState.data = [produto(), produto({ id: 'p2', name: 'Garrafa' })];
    montar();
    expect(screen.getAllByTestId('seo-product-row')).toHaveLength(2);
    expect(screen.getAllByText('sem meta title').length).toBeGreaterThan(0);
  });

  it('liga o produto a tela de detalhe', () => {
    produtosState.data = [produto()];
    montar();
    expect(screen.getByRole('link', { name: 'Caneta metal' })).toHaveAttribute(
      'href',
      '/produto/p1',
    );
  });

  it('troca o filtro ao clicar em Ótimo', () => {
    produtosState.data = [];
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Ótimo' }));
    expect(useSeoProductsSpy).toHaveBeenLastCalledWith({ status: 'otimo', search: '', page: 0 });
  });

  it('dispara o recalculo do produto', () => {
    produtosState.data = [produto()];
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Recalcular/ }));
    expect(mutate).toHaveBeenCalledWith('p1', expect.anything());
  });

  it('mostra estado vazio quando o filtro nao tem produto', () => {
    produtosState.data = [];
    montar();
    expect(screen.getByText('Nenhum produto neste filtro.')).toBeInTheDocument();
  });

  it('avisa e cita a migration quando a leitura falha', () => {
    produtosState.error = new Error('permission denied for view');
    montar();
    expect(screen.getByText(/Não foi possível ler o estado de SEO/)).toBeInTheDocument();
    expect(screen.getByText(/20261206163000_fix_seo_score_e_rpcs/)).toBeInTheDocument();
  });

  it('nao vaza a mensagem crua do banco no card de erro', () => {
    produtosState.error = new Error(
      'permission denied for function fn_seo_dashboard_overview (policy seo_admin_read)',
    );
    montar();
    expect(screen.queryByText(/fn_seo_dashboard_overview/)).not.toBeInTheDocument();
    expect(screen.queryByText(/seo_admin_read/)).not.toBeInTheDocument();
    expect(screen.getByText(/Não foi possível ler o estado de SEO/)).toBeInTheDocument();
  });
});
