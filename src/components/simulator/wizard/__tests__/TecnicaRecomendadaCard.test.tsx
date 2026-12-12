import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const hook = vi.fn();
vi.mock('@/hooks/simulator/useTecnicaRecomendada', () => ({
  useTecnicaRecomendada: (...a: unknown[]) => hook(...a),
}));

import { TecnicaRecomendadaCard } from '../TecnicaRecomendadaCard';

const props = { productName: 'Caneta', categoryName: 'Canetas', nCores: 1, quantity: 100 };

describe('TecnicaRecomendadaCard', () => {
  it('mostra top 3 com motivo e alerta', () => {
    hook.mockReturnValue({
      isLoading: false,
      isError: false,
      data: [1, 2, 3, 4].map((n) => ({
        rank: n,
        codigoTabela: `T${n}`,
        nome: `Técnica ${n}`,
        grupoTecnica: null,
        motivo: `motivo ${n}`,
        alerta: n === 1 ? 'ATENCAO: cuidado' : null,
      })),
    });
    render(<TecnicaRecomendadaCard {...props} />);
    expect(screen.getByText('Técnica 3')).toBeInTheDocument();
    expect(screen.queryByText('Técnica 4')).toBeNull();
    expect(screen.getByText('ATENCAO: cuidado')).toBeInTheDocument();
  });

  it('estado vazio orienta escolha manual', () => {
    hook.mockReturnValue({ isLoading: false, isError: false, data: [] });
    render(<TecnicaRecomendadaCard {...props} />);
    expect(screen.getByText(/Sem recomendação segura/)).toBeInTheDocument();
  });

  it('estado de erro não bloqueia', () => {
    hook.mockReturnValue({ isLoading: false, isError: true, data: undefined });
    render(<TecnicaRecomendadaCard {...props} />);
    expect(screen.getByText(/Escolha a técnica manualmente/)).toBeInTheDocument();
  });

  it('trocar para arte complexa refaz a consulta com o novo parâmetro', () => {
    hook.mockReturnValue({ isLoading: true, isError: false, data: undefined });
    render(<TecnicaRecomendadaCard {...props} />);
    fireEvent.click(screen.getByText('Arte complexa'));
    const last = hook.mock.calls.at(-1)?.[0] as { p_complexidade_arte: string };
    expect(last.p_complexidade_arte).toBe('complexa');
  });
});
