import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { CargoDoColaborador } from '../UserTable';

const mockUseDpColaboradores = vi.fn();

vi.mock('@/hooks/admin/useDpColaboradores', () => ({
  useDpColaboradores: () => mockUseDpColaboradores(),
}));

const ANA = {
  nome: 'Ana',
  email: 'ana@promo.com.br',
  cargo: 'Gerente Comercial',
  departamento: 'Comercial',
  status: 'ativo',
  data_admissao: '2026-01-10',
};

beforeEach(() => {
  mockUseDpColaboradores.mockReset();
});

/**
 * A ponte do RH (`dp-colaboradores-bridge`) pode estar fora do ar. Antes, a
 * coluna caía em "—" nesse caso, que é o mesmo símbolo de "não é pessoa do RH":
 * o admin não tinha como distinguir falha de ausência de cadastro.
 */
describe('CargoDoColaborador', () => {
  it('mostra cargo e departamento quando acha a pessoa pelo e-mail', () => {
    mockUseDpColaboradores.mockReturnValue({
      data: [ANA],
      isError: false,
      isLoading: false,
    });

    render(<CargoDoColaborador email="ANA@promo.com.br" />);

    expect(screen.getByText('Gerente Comercial')).toBeInTheDocument();
    expect(screen.getByText('Comercial')).toBeInTheDocument();
  });

  it('usa o traço quando a fonte respondeu e a pessoa não está no RH', () => {
    mockUseDpColaboradores.mockReturnValue({
      data: [ANA],
      isError: false,
      isLoading: false,
    });

    render(<CargoDoColaborador email="robo@promo.com.br" />);

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByTestId('cargo-rh-indisponivel')).not.toBeInTheDocument();
  });

  it('não finge ausência de cargo quando a ponte do RH falha', () => {
    mockUseDpColaboradores.mockReturnValue({
      data: undefined,
      isError: true,
      isLoading: false,
    });

    render(<CargoDoColaborador email="ana@promo.com.br" />);

    expect(screen.getByTestId('cargo-rh-indisponivel')).toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('não mostra erro nem traço enquanto carrega', () => {
    mockUseDpColaboradores.mockReturnValue({
      data: undefined,
      isError: false,
      isLoading: true,
    });

    render(<CargoDoColaborador email="ana@promo.com.br" />);

    expect(screen.queryByTestId('cargo-rh-indisponivel')).not.toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('não acusa falha quando o usuário nem tem e-mail', () => {
    mockUseDpColaboradores.mockReturnValue({
      data: [ANA],
      isError: false,
      isLoading: false,
    });

    render(<CargoDoColaborador email={null} />);

    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
