import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  cobertura: {
    isLoading: false,
    isError: false,
    data: null as unknown,
    refetch: vi.fn(),
  },
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('sonner', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/products/usePackagingCoverage', () => ({
  PACKAGING_COVERAGE_KEY: ['packaging-coverage'],
  usePackagingCoverage: () => mocks.cobertura,
}));

const { PackagingLinkDialog, filtrarCaixas } =
  await import('@/components/admin/packaging/PackagingLinkDialog');

const CAIXA = {
  id: 'k1',
  sku: 'CX50PP',
  name: 'Caixa dobrável',
  fornecedor: 'Asia',
  packaging_material: 'papelão',
  internal_height_cm: 10,
  internal_width_cm: 25,
  internal_length_cm: 31,
  weight_g: 180,
  cost_price: 4.5,
  qtd_produtos_compativeis: 3,
};
const CAIXA_SEM_MEDIDA = {
  ...CAIXA,
  id: 'k2',
  sku: 'CX01PP',
  name: 'Sem medida',
  internal_height_cm: null,
};

const PRODUTO = {
  id: 'p1',
  sku: 'BN10P',
  name: 'Boné',
  fornecedor: 'Asia',
  dimensoes: null,
  height_cm: 12,
  width_cm: 20,
  length_cm: 25,
  weight_g: 90,
};

function renderDialog(produto: typeof PRODUTO | null = PRODUTO, onOpenChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  render(createElement(PackagingLinkDialog, { produto, onOpenChange }), { wrapper });
  return { onOpenChange };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cobertura.isLoading = false;
  mocks.cobertura.isError = false;
  mocks.cobertura.data = { embalagens: [CAIXA, CAIXA_SEM_MEDIDA] };
});

describe('filtrarCaixas', () => {
  it('descarta caixa sem medida interna e filtra por código, nome ou fornecedor', () => {
    const todas = [CAIXA, CAIXA_SEM_MEDIDA] as never;
    expect(filtrarCaixas(todas, '')).toHaveLength(1);
    expect(filtrarCaixas(todas, 'dobrável')).toHaveLength(1);
    expect(filtrarCaixas(todas, 'asia')).toHaveLength(1);
    expect(filtrarCaixas(todas, 'nada')).toHaveLength(0);
  });
});

describe('PackagingLinkDialog', () => {
  it('lista só caixas com medidas e vincula pela RPC como manual', async () => {
    mocks.rpc.mockResolvedValue({ data: { success: true, id: 'c1', fit: {} }, error: null });
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    expect(screen.getAllByTestId('vinculo-escolher')).toHaveLength(1);
    await user.click(screen.getByTestId('vinculo-escolher'));

    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith('fn_add_packaging_compatibility', {
      p_product_id: 'p1',
      p_packaging_id: 'k1',
      p_source: 'manual',
      p_recommended: false,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("'Não cabe' avisa com a folga e mantém o diálogo aberto", async () => {
    mocks.rpc.mockResolvedValue({
      data: { success: false, error: 'Não cabe', fit: { gap_min_mm: -3 } },
      error: null,
    });
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    await user.click(screen.getByTestId('vinculo-escolher'));

    await waitFor(() =>
      expect(mocks.toast.warning).toHaveBeenCalledWith(
        'Essa caixa não comporta o produto. Folga mínima: -3 mm.',
      ),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('erro de permissão mostra toast de erro', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: 'permission denied', code: '42501' },
    });
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByTestId('vinculo-escolher'));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalled());
    expect(String(mocks.toast.error.mock.calls[0][0])).toContain('Sem permissão');
  });

  it('produto sem medidas: aviso e botões desabilitados', () => {
    renderDialog({ ...PRODUTO, height_cm: null });
    expect(screen.getByTestId('vinculo-produto-sem-medidas')).toBeInTheDocument();
    expect(screen.getByTestId('vinculo-escolher')).toBeDisabled();
  });

  it('sem caixa com medidas mostra o vazio', () => {
    mocks.cobertura.data = { embalagens: [CAIXA_SEM_MEDIDA] };
    renderDialog();
    expect(screen.getByText('Nenhuma caixa cadastrada com medidas.')).toBeInTheDocument();
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mocks.cobertura.isLoading = true;
    renderDialog();
    expect(screen.getByTestId('vinculo-loading')).toBeInTheDocument();
  });

  it('erro ao carregar caixas oferece tentar de novo', async () => {
    mocks.cobertura.isError = true;
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(mocks.cobertura.refetch).toHaveBeenCalled();
  });

  it('fechado quando não há produto', () => {
    renderDialog(null);
    expect(screen.queryByText('Vincular caixa ao produto')).not.toBeInTheDocument();
  });
});
