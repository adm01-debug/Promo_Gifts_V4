import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: { isSupervisorOrAbove: false },
  query: {
    isLoading: false,
    isError: false,
    data: [] as unknown[],
    refetch: vi.fn(),
  },
  opcoes: [] as unknown[],
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/hooks/products/useProductIncludedPackagings', () => ({
  useProductIncludedPackagings: (id: string, opts: unknown) => {
    mocks.opcoes.push([id, opts]);
    return mocks.query;
  },
}));

const { IncludedPackagingsSection, formatPrintArea } =
  await import('@/components/products/IncludedPackagingsSection');

const EMBALAGEM = {
  id: 'e1',
  name: 'Estojo kraft',
  material: 'Papelão',
  color: 'Kraft',
  finish: null,
  has_inner_cradle: true,
  cradle_material: 'EVA',
  internal_height_cm: 5,
  internal_width_cm: 10,
  internal_length_cm: 20,
  internal_diameter_cm: null,
  can_be_customized: true,
  print_areas: [
    {
      id: 'a1',
      area_name: 'Tampa',
      shape: 'retângulo',
      width_mm: 50,
      height_mm: 20,
      diameter_mm: null,
      position: null,
      max_colors: 2,
      display_order: 1,
    },
  ],
  techniques: [
    {
      id: 't1',
      technique_name: 'Hot stamping',
      is_recommended: true,
      min_quantity: 100,
      max_colors: 1,
      setup_cost: 80,
      unit_cost: 1.2,
      has_custom_pricing: false,
      display_order: 1,
    },
  ],
};

beforeEach(() => {
  mocks.auth.isSupervisorOrAbove = false;
  mocks.query.isLoading = false;
  mocks.query.isError = false;
  mocks.query.data = [];
  mocks.opcoes.length = 0;
});

describe('IncludedPackagingsSection', () => {
  it('mostra embalagem, áreas de gravação e técnicas', () => {
    mocks.query.data = [EMBALAGEM];
    render(<IncludedPackagingsSection productId="p1" />);
    expect(screen.getByText('Embalagem inclusa')).toBeTruthy();
    expect(screen.getByText('Estojo kraft')).toBeTruthy();
    expect(screen.getByText(/Berço de EVA/)).toBeTruthy();
    expect(screen.getByTestId('areas-gravacao').textContent).toContain('50 × 20 mm');
    expect(screen.getByTestId('tecnicas-embalagem').textContent).toContain('Hot stamping');
    expect(screen.getByTestId('tecnicas-embalagem').textContent).toContain('até 1 cor');
  });

  it('vendedor não vê custo e a busca não pede custo', () => {
    mocks.query.data = [EMBALAGEM];
    render(<IncludedPackagingsSection productId="p1" />);
    const texto = screen.getByTestId('tecnicas-embalagem').textContent ?? '';
    expect(texto).not.toMatch(/setup/i);
    expect(texto).not.toMatch(/unitário/i);
    expect(mocks.opcoes[0]).toEqual(['p1', { includeCosts: false, enabled: true }]);
  });

  it('coordenação/admin vê setup e custo unitário', () => {
    mocks.auth.isSupervisorOrAbove = true;
    mocks.query.data = [EMBALAGEM];
    render(<IncludedPackagingsSection productId="p1" />);
    const texto = screen.getByTestId('tecnicas-embalagem').textContent ?? '';
    expect(texto).toMatch(/setup R\$\s?80,00/);
    expect(texto).toMatch(/unitário R\$\s?1,20/);
    expect(mocks.opcoes[0]).toEqual(['p1', { includeCosts: true, enabled: true }]);
  });

  it('vazio esconde a seção', () => {
    const { container } = render(<IncludedPackagingsSection productId="p1" />);
    expect(container.textContent).toBe('');
  });

  it('mostra skeleton enquanto carrega', () => {
    mocks.query.isLoading = true;
    render(<IncludedPackagingsSection productId="p1" />);
    expect(screen.getByTestId('embalagem-inclusa-loading')).toBeTruthy();
  });

  it('mostra erro com botão de tentar de novo', () => {
    mocks.query.isError = true;
    render(<IncludedPackagingsSection productId="p1" />);
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível');
    screen.getByRole('button', { name: /tentar de novo/i }).click();
    expect(mocks.query.refetch).toHaveBeenCalled();
  });
});

describe('formatPrintArea', () => {
  it('usa diâmetro quando existe', () => {
    expect(
      formatPrintArea({
        id: 'a',
        area_name: 'Lateral',
        position: null,
        shape: 'círculo',
        width_mm: null,
        height_mm: null,
        diameter_mm: 30,
        max_colors: 1,
        display_order: 1,
      }),
    ).toBe('Lateral · círculo · Ø 30 mm · até 1 cor');
  });
});
