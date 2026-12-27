import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type * as PlanModuleNS from '@/hooks/stock/useRupturePurchasePlan';
import RupturePurchasePlanPage from '../RupturePurchasePlanPage';

type PlanModule = typeof PlanModuleNS;
type PurchasePlanRow = PlanModuleNS.PurchasePlanRow;

const planoState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const confiancaState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const itensState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const itensSpy = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/admin/stock/IntelligenceActionLists', () => ({
  IntelligenceActionLists: () => null,
}));

vi.mock('@/hooks/stock/useRupturePurchasePlan', async (importOriginal) => {
  const actual = await importOriginal<PlanModule>();
  return {
    ...actual,
    usePurchasePlan: () => planoState,
    useRuptureConfidenceAudit: () => confiancaState,
    useRuptureItemsByLevel: (nivel: string | null, page: number) => {
      itensSpy(nivel, page);
      return itensState;
    },
  };
});

function plano(over: Partial<PurchasePlanRow> = {}): PurchasePlanRow {
  return {
    supplierId: 's1',
    supplierName: 'XBZ Brindes',
    nivel: 'CRÍTICO',
    totalSkus: 891,
    totalGapUnidades: 1534144,
    valorCompra: 14793885.62,
    piorCobertura: 0.4,
    maiorEma: 926.6,
    skusComAnomalia: 160,
    avgScore: 70,
    maxScore: 99,
    ...over,
  };
}

beforeEach(() => {
  planoState.data = undefined;
  planoState.isLoading = false;
  planoState.error = null;
  confiancaState.data = undefined;
  confiancaState.isLoading = false;
  confiancaState.error = null;
  itensState.data = undefined;
  itensState.isLoading = false;
  itensState.error = null;
  itensSpy.mockReset();
});

describe('RupturePurchasePlanPage', () => {
  it('mostra o titulo', () => {
    planoState.data = [];
    render(<RupturePurchasePlanPage />);
    expect(screen.getByTestId('page-title-plano-compra')).toHaveTextContent(
      'Plano de compra da ruptura',
    );
  });

  it('mostra o valor em reais por nivel', () => {
    planoState.data = [plano()];
    render(<RupturePurchasePlanPage />);
    const card = screen.getByTestId('valor-CRÍTICO');
    expect(card.textContent).toContain('R$');
    expect(card.textContent).toContain('14.793.886');
  });

  it('avisa que RUPTURA nao tem sinal de demanda', () => {
    planoState.data = [plano({ nivel: 'RUPTURA', valorCompra: 91225.65, totalGapUnidades: 4054 })];
    render(<RupturePurchasePlanPage />);
    expect(screen.getByTestId('aviso-sem-sinal')).toHaveTextContent(/Sem sinal de demanda/);
  });

  it('nao mostra o aviso em CRITICO', () => {
    planoState.data = [plano()];
    render(<RupturePurchasePlanPage />);
    expect(screen.queryByTestId('aviso-sem-sinal')).not.toBeInTheDocument();
  });

  it('diz que os niveis nao se somam', () => {
    planoState.data = [plano()];
    render(<RupturePurchasePlanPage />);
    expect(screen.getByText(/não se somam entre níveis/)).toBeInTheDocument();
  });

  it('lista uma linha por fornecedor x nivel', () => {
    planoState.data = [
      plano(),
      plano({ supplierId: 's2', supplierName: 'Só Marcas', valorCompra: 4810679.39 }),
      plano({ nivel: 'ALERTA', valorCompra: 1935542.17 }),
    ];
    render(<RupturePurchasePlanPage />);
    expect(screen.getAllByTestId('fornecedor-linha')).toHaveLength(3);
  });

  it('nao busca itens antes de abrir um nivel', () => {
    planoState.data = [plano()];
    render(<RupturePurchasePlanPage />);
    expect(itensSpy).toHaveBeenCalledWith(null, 0);
    expect(screen.queryByTestId('itens-do-nivel')).not.toBeInTheDocument();
  });

  it('abre os itens do nivel ao clicar em Ver itens', () => {
    planoState.data = [plano()];
    itensState.data = [
      {
        vssId: 'v1',
        variantId: null,
        supplierId: 's1',
        supplierName: 'XBZ Brindes',
        supplierSku: 'SKU-1',
        nivel: 'CRÍTICO',
        prioridade: 2,
        score: 90,
        coberturaDias: 0.4,
        leadTimeDias: 10,
        emaDiaria: 926.6,
        stockTotal: 12,
        gapUnidades: 1200,
        valorEstoque: 100,
        confidenceLevel: 'media',
        anomaliaSpike: true,
      },
    ];
    render(<RupturePurchasePlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver itens' }));
    expect(itensSpy).toHaveBeenLastCalledWith('CRÍTICO', 0);
    expect(screen.getByTestId('itens-do-nivel')).toBeInTheDocument();
    expect(screen.getByTestId('item-ruptura')).toHaveTextContent('SKU-1');
    expect(screen.getByText('pico suspeito')).toBeInTheDocument();
  });

  it('mostra os fornecedores com sinal menos confiavel', () => {
    planoState.data = [plano()];
    confiancaState.data = [
      {
        supplierName: 'XBZ Brindes',
        nivel: 'CRÍTICO',
        confidenceLevel: 'baixa',
        totalVss: 100,
        insuficiente: 40,
        baixa: 30,
        media: 20,
        alta: 10,
        pctAltaMedia: 30,
      },
    ];
    render(<RupturePurchasePlanPage />);
    expect(screen.getByTestId('confianca-linha')).toHaveTextContent('30% confiável');
  });

  it('avisa e cita a migration quando a leitura falha', () => {
    planoState.error = new Error('acesso negado');
    render(<RupturePurchasePlanPage />);
    expect(screen.getByText(/Não foi possível ler o plano de compra/)).toBeInTheDocument();
    expect(screen.getByText(/20261216094516_fn_rupture_plano_compra/)).toBeInTheDocument();
  });

  it('mostra estado vazio quando nao ha falta de estoque', () => {
    planoState.data = [];
    render(<RupturePurchasePlanPage />);
    expect(
      screen.getByText('Nenhum fornecedor com falta de estoque no último cálculo.'),
    ).toBeInTheDocument();
  });
});
