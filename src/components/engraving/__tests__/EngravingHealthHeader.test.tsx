import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const hook = vi.fn();
const auth = { isSupervisorOrAbove: true };

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/gravacao/useEngravingHealthCheck', () => ({
  useEngravingHealthCheck: (...a: unknown[]) => hook(...a),
}));

import { EngravingHealthHeader } from '@/components/engraving/EngravingHealthHeader';

const base = {
  timestamp: '2026-12-09T07:30:00Z',
  alertas: [],
  funcoes_rpc: { fn_get_customization_price: true, fn_get_product_customization_options: true },
  cobertura: { produtos_ativos: 8047, com_tecnica: 3657, sem_tecnica: 4390, pct_cobertura: 45.4 },
};
const ok = (data: object) => ({
  data,
  isLoading: false,
  isError: false,
  isFetching: false,
  permissionDenied: false,
  refetch: vi.fn(),
});

beforeEach(() => {
  vi.clearAllMocks();
  auth.isSupervisorOrAbove = true;
});

describe('EngravingHealthHeader', () => {
  it('CRITICO com alerta e cobertura', () => {
    hook.mockReturnValue(
      ok({
        ...base,
        status_geral: 'CRITICO',
        alertas: [
          {
            paradoxo: 'P2',
            severidade: 'CRITICO',
            descricao: 'Produtos ativos sem nenhuma técnica de gravação configurada',
            count: 4390,
            acao: 'Mapear via print_area_techniques',
          },
        ],
      }),
    );
    render(<EngravingHealthHeader />);
    expect(screen.getByTestId('engraving-health-status')).toHaveTextContent('Crítico');
    expect(screen.getByTestId('engraving-health-alerts')).toHaveTextContent('4390');
    expect(screen.getByTestId('engraving-health-coverage')).toHaveTextContent('45.4%');
  });

  it('DEGRADADO', () => {
    hook.mockReturnValue(ok({ ...base, status_geral: 'DEGRADADO' }));
    render(<EngravingHealthHeader />);
    expect(screen.getByTestId('engraving-health-status')).toHaveTextContent('Degradado');
  });

  it('SAUDAVEL sem alertas', () => {
    hook.mockReturnValue(ok({ ...base, status_geral: 'SAUDAVEL' }));
    render(<EngravingHealthHeader />);
    expect(screen.getByTestId('engraving-health-status')).toHaveTextContent('Saudável');
    expect(screen.getByTestId('engraving-health-no-alerts')).toBeInTheDocument();
  });

  it('marca RPC com falha', () => {
    hook.mockReturnValue(
      ok({
        ...base,
        status_geral: 'DEGRADADO',
        funcoes_rpc: { fn_get_customization_price: false },
      }),
    );
    render(<EngravingHealthHeader />);
    expect(screen.getByLabelText('falhou')).toBeInTheDocument();
  });

  it('carregando', () => {
    hook.mockReturnValue({ isLoading: true, permissionDenied: false });
    render(<EngravingHealthHeader />);
    expect(screen.getByTestId('engraving-health-loading')).toBeInTheDocument();
  });

  it('erro com botão de tentar novamente', () => {
    hook.mockReturnValue({
      isLoading: false,
      isError: true,
      error: new Error('falhou'),
      permissionDenied: false,
      refetch: vi.fn(),
    });
    render(<EngravingHealthHeader />);
    expect(screen.getByTestId('engraving-health-error')).toHaveTextContent('falhou');
  });

  it('sem permissão (42501): não renderiza nada', () => {
    hook.mockReturnValue({ isLoading: false, isError: true, permissionDenied: true });
    const { container } = render(<EngravingHealthHeader />);
    expect(container).toBeEmptyDOMElement();
  });

  it('usuário comum: não renderiza e não consulta', () => {
    auth.isSupervisorOrAbove = false;
    hook.mockReturnValue({ isLoading: false, permissionDenied: false });
    const { container } = render(<EngravingHealthHeader />);
    expect(container).toBeEmptyDOMElement();
    expect(hook).toHaveBeenCalledWith(false);
  });
});
