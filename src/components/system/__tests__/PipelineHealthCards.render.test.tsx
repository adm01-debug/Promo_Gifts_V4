/**
 * Prova de render dos cartões ligados em /admin/status: o barril monta os três
 * pipelines (Medalhão, raspagem por fornecedor, automação do catálogo). Os dois
 * últimos existiam prontos e nenhuma tela os montava.
 */
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PipelineHealthCards } from '../PipelineHealthCards';

const vazio = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  isRefetching: false,
};

vi.mock('@/hooks/admin/useMedallionHealth', () => ({ useMedallionHealth: () => vazio }));
vi.mock('@/hooks/admin/useFunilProdutos', () => ({ useFunilProdutos: () => vazio }));
vi.mock('@/hooks/admin/useSupplierPipelineHealth', () => ({
  useSupplierPipelineHealth: () => vazio,
}));
vi.mock('@/hooks/admin/useAutomationStats', () => ({ useAutomationStats: () => vazio }));

afterEach(cleanup);

describe('PipelineHealthCards', () => {
  it('monta os cartões de pipeline', () => {
    render(<PipelineHealthCards />);
    expect(screen.getByText(/Pipeline Medalhão/)).toBeTruthy();
    expect(screen.getByText(/Funil de produtos por fornecedor/)).toBeTruthy();
    expect(screen.getByText(/Saúde por fornecedor/)).toBeTruthy();
    expect(screen.getByText(/Automação do catálogo/)).toBeTruthy();
  });

  it('cada cartão oferece o botão de atualizar', () => {
    render(<PipelineHealthCards />);
    expect(screen.getAllByRole('button', { name: /Atualizar/ }).length).toBeGreaterThanOrEqual(3);
  });
});
