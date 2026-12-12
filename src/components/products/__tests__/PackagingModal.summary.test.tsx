import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({
  query: {
    data: undefined as unknown,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  },
  enabledArgs: [] as boolean[],
}));

vi.mock('@/hooks/products/useProductPackagingSummary', () => ({
  useProductPackagingSummary: (_id: string, enabled: boolean) => {
    mocks.enabledArgs.push(enabled);
    return mocks.query;
  },
}));

const { PackagingModal } = await import('@/components/products/PackagingModal');

const BASE = {
  isOpen: true,
  onClose: vi.fn(),
  packingType: null,
  boxImage: null,
  boxWidthMm: null,
  boxHeightMm: null,
  boxLengthMm: null,
  boxWeightKg: null,
  boxQuantity: null,
  boxVolumeCm3: null,
};

const RESUMO = {
  included: [
    {
      id: 'i1',
      name: 'Estojo metálico',
      material: 'Metal',
      color: 'Preto',
      can_customize: true,
      can_disable: true,
      has_cradle: true,
      dims_internal: { h: 2, w: 3, l: 15 },
      areas_count: 2,
      techniques: ['Laser'],
    },
  ],
  compatible: [
    {
      packaging_id: 'k1',
      sku: 'CX1',
      name: 'Caixa kraft',
      fit_rating: 'good',
      gap_min_mm: 4,
      recommended: true,
      same_supplier: true,
      supplier: 'Asia',
      price: 2.5,
    },
    {
      packaging_id: 'k2',
      sku: 'CX2',
      name: 'Caixa sem preço',
      fit_rating: 'tight',
      gap_min_mm: 1,
      recommended: false,
      same_supplier: false,
      supplier: null,
      price: null,
    },
  ],
  has_packaging: true,
  has_options: true,
};

function renderModal(props: Record<string, unknown> = {}) {
  // O modal monta CompatiblePackagingsList, que usa react-query de verdade.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    createElement(
      QueryClientProvider,
      { client },
      createElement(PackagingModal, { ...BASE, productId: 'p1', ...props }),
    ),
  );
}

beforeEach(() => {
  mocks.query = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() };
  mocks.enabledArgs = [];
});

describe('PackagingModal — resumo de embalagens', () => {
  it('mostra a embalagem inclusa e as compatíveis, escondendo preço nulo', () => {
    mocks.query.data = RESUMO;
    renderModal();
    expect(screen.getByText('Embalagem inclusa')).toBeInTheDocument();
    expect(screen.getByText('personalizável')).toBeInTheDocument();
    expect(screen.getByText('removível')).toBeInTheDocument();
    expect(screen.getByText('berço interno')).toBeInTheDocument();
    expect(
      screen.getByText(/Interno 2 × 3 × 15 cm · 2 áreas de gravação · 1 técnica/),
    ).toBeInTheDocument();
    expect(screen.getByText('Embalagens compatíveis')).toBeInTheDocument();
    expect(screen.getAllByTestId('packaging-compatible')[0].children).toHaveLength(2);
    expect(screen.getByText('recomendada')).toBeInTheDocument();
    expect(screen.getByText('Encaixe bom')).toBeInTheDocument();
    expect(screen.getByText('Encaixe justo')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*2,50/)).toBeInTheDocument();
    expect(screen.getAllByText(/\/un/)).toHaveLength(1);
    expect(screen.getByText(/folga 4 mm/)).toBeInTheDocument();
  });

  it('mostra vazio quando não há embalagem inclusa nem opção', () => {
    mocks.query.data = { included: [], compatible: [], has_packaging: false, has_options: false };
    renderModal();
    expect(screen.getByText('Sem embalagem cadastrada.')).toBeInTheDocument();
  });

  it('mostra erro com nova tentativa', async () => {
    mocks.query.isError = true;
    const user = userEvent.setup();
    renderModal();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(mocks.query.refetch).toHaveBeenCalled();
  });

  it('mostra esqueleto enquanto carrega e só consulta com o modal aberto', () => {
    mocks.query.isLoading = true;
    renderModal({ isOpen: false });
    expect(mocks.enabledArgs.every((e) => !e)).toBe(true);
    mocks.enabledArgs = [];
    renderModal({ isOpen: true });
    expect(screen.getByTestId('packaging-summary-loading')).toBeInTheDocument();
    expect(mocks.enabledArgs.every((e) => e)).toBe(true);
  });

  it('sem productId o modal não renderiza o resumo', () => {
    mocks.query.data = RESUMO;
    renderModal({ productId: undefined });
    expect(screen.queryByTestId('packaging-summary')).not.toBeInTheDocument();
  });
});
