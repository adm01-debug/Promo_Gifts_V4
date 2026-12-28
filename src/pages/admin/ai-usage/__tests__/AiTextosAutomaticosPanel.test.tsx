import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AiTextosAutomaticosPanel } from '../AiTextosAutomaticosPanel';
import { avisoDoMotivo, lerConfig, lerExecucao, somarGasto } from '@/lib/ai/textos-automaticos';

const state = vi.hoisted(() => ({
  consulta: { data: undefined as unknown, isLoading: false, error: null as unknown },
  refetch: vi.fn(),
  pausar: vi.fn(async (_pausado: boolean) => {}),
}));

vi.mock('@/hooks/intelligence/useAiTextosAutomaticos', () => ({
  useAiTextosAutomaticos: () => ({ ...state.consulta, refetch: state.refetch, isFetching: false }),
  usePausarTextosAutomaticos: () => ({ mutateAsync: state.pausar, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const dados = {
  naFila: 893,
  feitosHoje: 12,
  comErro: 1,
  gasto: { hoje: 0.0123, inicial: 0.2 },
  config: { pausado: false, tetoDiarioUsd: 0.5, tetoCargaInicialUsd: 5 },
  execucao: { em: '2026-12-28T12:00:00Z', motivo: 'sem_saldo', gravados: 5, recusados: 0 },
  falhas: [
    {
      id: 'f1',
      produto: 'Caneca azul',
      tentativas: 3,
      vaiTentarDeNovo: false,
      motivo: 'Desistiu após 3 tentativas. Texto recusado: resposta vazia',
    },
  ],
};

beforeEach(() => {
  state.consulta = { data: undefined, isLoading: false, error: null };
  state.pausar.mockClear();
  state.refetch.mockClear();
});

describe('AiTextosAutomaticosPanel', () => {
  it('mostra skeleton ao carregar e erro com nova tentativa', () => {
    state.consulta.isLoading = true;
    const { unmount } = render(<AiTextosAutomaticosPanel />);
    expect(screen.getByTestId('ai-textos-loading')).toBeTruthy();
    unmount();

    state.consulta = { data: undefined, isLoading: false, error: new Error('sem acesso') };
    render(<AiTextosAutomaticosPanel />);
    expect(screen.getByText('sem acesso')).toBeTruthy();
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(state.refetch).toHaveBeenCalled();
  });

  it('mostra fila, gasto contra o teto, motivo da parada e falha', () => {
    state.consulta.data = dados;
    render(<AiTextosAutomaticosPanel />);
    expect(screen.getByText('893')).toBeTruthy();
    expect(screen.getByText('teto de US$ 5,00')).toBeTruthy();
    expect(screen.getByText('A conta do DeepSeek está sem saldo.')).toBeTruthy();
    expect(screen.getByText('Caneca azul')).toBeTruthy();
    expect(screen.getByText('Desistiu')).toBeTruthy();
  });

  it('o interruptor pausa a geração', () => {
    state.consulta.data = dados;
    render(<AiTextosAutomaticosPanel />);
    fireEvent.click(screen.getByRole('switch', { name: 'Gerar textos automaticamente' }));
    expect(state.pausar).toHaveBeenCalledWith(true);
  });
});

describe('leitura dos textos automáticos', () => {
  it('usa os tetos padrão sem configuração e ignora execução sem data', () => {
    expect(lerConfig(undefined)).toEqual({
      pausado: false,
      tetoDiarioUsd: 0.5,
      tetoCargaInicialUsd: 5,
    });
    expect(lerExecucao({})).toBeNull();
    expect(avisoDoMotivo('pausado')).toBeNull();
  });

  it('separa o gasto de hoje do gasto da carga inicial', () => {
    const agora = new Date('2026-12-28T12:00:00Z');
    expect(
      somarGasto(
        [
          {
            estimated_cost_usd: 1,
            created_at: '2026-12-28T10:00:00Z',
            metadata: { carga: 'diaria' },
          },
          {
            estimated_cost_usd: 2,
            created_at: '2026-12-20T10:00:00Z',
            metadata: { carga: 'inicial' },
          },
        ],
        agora,
      ),
    ).toEqual({ hoje: 1, inicial: 2 });
  });
});
