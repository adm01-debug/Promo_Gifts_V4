import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  classes: { isLoading: false, isError: false, data: [] as unknown[], refetch: vi.fn() },
  cobertura: { isLoading: false, isError: false, data: null as unknown, refetch: vi.fn() },
  preco: { isLoading: false, isError: false, data: [] as unknown[], refetch: vi.fn() },
  precoArgs: [] as unknown[],
  mutate: vi.fn(),
  pending: false,
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('sonner', () => ({ toast: mocks.toast }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/hooks/products/usePackagingCoverage', () => ({
  usePackagingCoverage: () => mocks.cobertura,
}));
vi.mock('@/hooks/products/usePackagingAdminTools', () => ({
  useProductsByPackingClass: () => mocks.classes,
  useBestPackagingPrice: (...args: unknown[]) => {
    mocks.precoArgs.push(args);
    return mocks.preco;
  },
  useDiscoverPackagings: () => ({ mutate: mocks.mutate, isPending: mocks.pending }),
}));

const { default: Page } = await import('@/pages/admin/AdminEmbalagensFerramentasPage');
const { discoverErrorMessage } =
  await import('@/components/admin/packaging/DiscoverPackagingsDialog');

const EMBALAGENS = {
  embalagens: [
    { id: 'e1', sku: 'CX-1', name: 'Caixa Um', fornecedor: 'Forn A' },
    { id: 'e2', sku: 'CX-2', name: 'Estojo Dois', fornecedor: null },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.classes = { isLoading: false, isError: false, data: [], refetch: vi.fn() };
  mocks.cobertura = { isLoading: false, isError: false, data: EMBALAGENS, refetch: vi.fn() };
  mocks.preco = { isLoading: false, isError: false, data: [], refetch: vi.fn() };
  mocks.precoArgs.length = 0;
  mocks.mutate.mockReset();
  mocks.pending = false;
  mocks.toast.success.mockReset();
  mocks.toast.error.mockReset();
});

describe('AdminEmbalagensFerramentasPage', () => {
  it('mostra o recorte por tipo de embalagem', () => {
    mocks.classes.data = [
      { packing_type: 'commercial', total: 6130, percentage: 76.2 },
      { packing_type: 'unknown', total: 18, percentage: 0.2 },
    ];
    renderPage();
    const tabela = screen.getByTestId('tabela-classes').textContent ?? '';
    expect(tabela).toContain('Comercial');
    expect(tabela).toContain('Sem classificação');
    expect(tabela).toContain('76,2%');
  });

  it('estados de carregamento, erro e vazio do recorte', () => {
    mocks.classes.isLoading = true;
    const { unmount } = renderPage();
    expect(screen.getByTestId('classes-loading')).toBeTruthy();
    unmount();

    mocks.classes = { isLoading: false, isError: true, data: [], refetch: mocks.classes.refetch };
    const r2 = renderPage();
    expect(screen.getAllByRole('alert')[0].textContent).toContain('contagem por tipo');
    r2.unmount();

    mocks.classes = { isLoading: false, isError: false, data: [], refetch: vi.fn() };
    renderPage();
    expect(screen.getByTestId('classes-vazio')).toBeTruthy();
  });

  it('filtra embalagens pela busca', async () => {
    renderPage();
    expect(screen.getByTestId('tabela-embalagens-precos').textContent).toContain('Estojo Dois');
    await userEvent.type(screen.getByLabelText('Buscar embalagem'), 'caixa');
    const texto = screen.getByTestId('tabela-embalagens-precos').textContent ?? '';
    expect(texto).toContain('Caixa Um');
    expect(texto).not.toContain('Estojo Dois');
  });

  it('abre preços por fornecedor com quantidade padrão 100 e mostra vazio explícito', async () => {
    renderPage();
    await userEvent.click(screen.getAllByRole('button', { name: 'Preços por fornecedor' })[0]);
    expect(await screen.findByTestId('precos-vazio')).toBeTruthy();
    expect(screen.getByTestId('precos-vazio').textContent).toContain('ainda não tem tela');
    const ultimo = mocks.precoArgs[mocks.precoArgs.length - 1];
    expect(ultimo).toEqual(['e1', 100, true]);
  });

  it('mostra a tabela de fornecedores em BRL', async () => {
    mocks.preco.data = [
      {
        supplier_id: 's1',
        supplier_name: 'Forn A',
        unit_price: 1.5,
        total_price: 150,
        lead_time_days: 7,
      },
    ];
    renderPage();
    await userEvent.click(screen.getAllByRole('button', { name: 'Preços por fornecedor' })[0]);
    const tabela = (await screen.findByTestId('tabela-precos-fornecedor')).textContent ?? '';
    expect(tabela).toContain('Forn A');
    expect(tabela).toMatch(/R\$\s?1,50/);
    expect(tabela).toContain('7 dias');
  });

  it('roda o cálculo com os padrões e avisa o resultado', async () => {
    mocks.mutate.mockImplementation((_args: unknown, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({
        inserted: 0,
        ranked: 0,
        limits_mm: { min: 2, tight: 5, good: 15, max: 50 },
      }),
    );
    renderPage();
    await userEvent.click(screen.getByTestId('abrir-calcular-compatibilidades'));
    await userEvent.click(await screen.findByTestId('rodar-compatibilidades'));
    expect(mocks.mutate.mock.calls[0][0]).toEqual({
      minFitRating: 'good',
      configType: 'default',
      onlyMissing: true,
    });
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
    expect(screen.getByTestId('resultado-compatibilidades').textContent).toContain('Folga usada');
  });

  it('42501 vira mensagem de permissão', async () => {
    mocks.mutate.mockImplementation((_args: unknown, opts: { onError: (e: unknown) => void }) =>
      opts.onError({ code: '42501', message: 'forbidden' }),
    );
    renderPage();
    await userEvent.click(screen.getByTestId('abrir-calcular-compatibilidades'));
    await userEvent.click(await screen.findByTestId('rodar-compatibilidades'));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith(expect.stringContaining('Só administradores')),
    );
  });

  it('botão fica desabilitado durante a execução', async () => {
    mocks.pending = true;
    renderPage();
    await userEvent.click(screen.getByTestId('abrir-calcular-compatibilidades'));
    const botao = (await screen.findByTestId('rodar-compatibilidades')) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(botao.textContent).toContain('Calculando');
  });
});

describe('discoverErrorMessage', () => {
  it('usa a mensagem do erro quando não é 42501', () => {
    expect(discoverErrorMessage({ message: 'timeout' })).toBe('timeout');
    expect(discoverErrorMessage(null)).toBe('Erro desconhecido.');
  });
});
