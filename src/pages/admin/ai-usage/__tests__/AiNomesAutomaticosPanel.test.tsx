import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AiNomesAutomaticosPanel } from '../AiNomesAutomaticosPanel';
import { lerPainelDeNomes } from '@/lib/ai/nomes-automaticos';

const state = vi.hoisted(() => ({
  consulta: { data: undefined as unknown, isLoading: false, error: null as unknown },
  refetch: vi.fn(),
  ligar: vi.fn(async (_ligado: boolean) => {}),
  desfazer: vi.fn(async (_productId: string) => true),
}));

vi.mock('@/hooks/intelligence/useAiNomesAutomaticos', () => ({
  useAiNomesAutomaticos: () => ({ ...state.consulta, refetch: state.refetch, isFetching: false }),
  useLigarNomesAutomaticos: () => ({ mutateAsync: state.ligar, isPending: false }),
  useDesfazerNomeAutomatico: () => ({ mutateAsync: state.desfazer, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const doBanco = {
  ligado: false,
  repetidos_produtos: 3894,
  repetidos_nomes: 1080,
  na_fila: 2641,
  trocados: 1,
  execucao: null,
  ultimos: [
    {
      id: 1,
      product_id: 'p1',
      codigo: 'GA8850P',
      nome_antigo: 'Garrafa térmica',
      nome_novo: 'Garrafa térmica 1,7 l',
      criado_em: '2026-12-28T12:00:00Z',
    },
  ],
};

beforeEach(() => {
  state.consulta = { data: undefined, isLoading: false, error: null };
  state.ligar.mockClear();
  state.desfazer.mockClear();
  state.refetch.mockClear();
});

describe('AiNomesAutomaticosPanel', () => {
  it('mostra carregando, erro com nova tentativa e banco ainda sem a parte', () => {
    state.consulta.isLoading = true;
    const carregando = render(<AiNomesAutomaticosPanel />);
    expect(screen.getByTestId('ai-nomes-loading')).toBeTruthy();
    carregando.unmount();

    state.consulta = { data: undefined, isLoading: false, error: new Error('sem acesso') };
    const comErro = render(<AiNomesAutomaticosPanel />);
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(state.refetch).toHaveBeenCalled();
    comErro.unmount();

    state.consulta = { data: null, isLoading: false, error: null };
    render(<AiNomesAutomaticosPanel />);
    expect(screen.getByText(/falta aplicar a parte do banco/)).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('mostra quantos restam, nome antigo e novo, e desfaz por produto', () => {
    state.consulta.data = lerPainelDeNomes(doBanco);
    render(<AiNomesAutomaticosPanel />);
    expect(screen.getByText('3.894')).toBeTruthy();
    expect(screen.getByText('em 1.080 nomes')).toBeTruthy();
    expect(screen.getByText('Garrafa térmica')).toBeTruthy();
    expect(screen.getByText('Garrafa térmica 1,7 l')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Desfazer o nome de/ }));
    expect(state.desfazer).toHaveBeenCalledWith('p1');
  });

  it('a chave geral aparece desligada e liga', () => {
    state.consulta.data = lerPainelDeNomes(doBanco);
    render(<AiNomesAutomaticosPanel />);
    expect(screen.getByText('Desligado')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('switch', { name: 'Completar nomes repetidos automaticamente' }),
    );
    expect(state.ligar).toHaveBeenCalledWith(true);
  });

  it('recusa resposta do banco fora do formato', () => {
    expect(() => lerPainelDeNomes({ ligado: 'sim' })).toThrow();
  });
});
