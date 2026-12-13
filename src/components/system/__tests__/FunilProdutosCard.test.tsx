import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FunilProdutos } from '@/lib/ops/funil-produtos';

const mockFunil = vi.fn();
vi.mock('@/hooks/admin/useFunilProdutos', () => ({ useFunilProdutos: () => mockFunil() }));

import { FunilProdutosCard } from '../FunilProdutosCard';

const etapa = (chave: string, rotulo: string, total: number, referencia: number) => ({
  chave,
  rotulo,
  total,
  referencia,
  perda: Math.max(referencia - total, 0),
});

const funil: FunilProdutos = {
  geradoEm: null,
  fornecedores: [
    {
      supplierId: 'f-1',
      codigo: 'XBZ',
      nome: 'XBZ Brindes',
      linhasBronze: 14171,
      linhasBronzeSemProduto: 5,
      padPendente: 0,
      padRejeitado: 0,
      etapas: [
        etapa('bronze', 'Bronze', 4841, 4841),
        etapa('ativo', 'Ativo no site', 4453, 4836),
        etapa('com_imagem', 'Com imagem', 4313, 4453),
      ],
      trava: { chave: 'ativo', rotulo: 'Ativo no site', perda: 383 },
    },
    {
      supplierId: 'f-2',
      codigo: 'STRICKER',
      nome: 'Spot',
      linhasBronze: 10,
      linhasBronzeSemProduto: 0,
      padPendente: 0,
      padRejeitado: 0,
      etapas: [etapa('bronze', 'Bronze', 10, 10)],
      trava: null,
    },
  ],
};

const state = (over: Record<string, unknown>) => ({
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  isRefetching: false,
  ...over,
});

const renderCard = () =>
  render(
    <MemoryRouter>
      <FunilProdutosCard />
    </MemoryRouter>,
  );

beforeEach(() => mockFunil.mockReset());

describe('FunilProdutosCard', () => {
  it('carregando: mostra esqueleto e nenhum fornecedor', () => {
    mockFunil.mockReturnValue(state({ isLoading: true }));
    renderCard();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.getByText(/Funil de produtos por fornecedor/)).toBeInTheDocument();
  });

  it('erro: mostra a mensagem da leitura', () => {
    mockFunil.mockReturnValue(
      state({ isError: true, error: new Error('forbidden: requer papel dev') }),
    );
    renderCard();
    expect(
      screen.getByText(/Falha ao ler o funil de produtos: forbidden: requer papel dev/),
    ).toBeInTheDocument();
  });

  it('vazio: avisa que não há fornecedor com produtos', () => {
    mockFunil.mockReturnValue(state({ data: { geradoEm: null, fornecedores: [] } }));
    renderCard();
    expect(screen.getByText('Nenhum fornecedor com produtos no Bronze.')).toBeInTheDocument();
  });

  it('com dados: estágios por fornecedor, destaque da trava e link da lista de imagem', () => {
    mockFunil.mockReturnValue(state({ data: funil }));
    renderCard();
    const xbz = screen.getByRole('region', { name: 'Funil XBZ Brindes' });
    expect(xbz).toHaveTextContent('14.171 linhas brutas · 5 sem produto na Prata');
    expect(xbz).toHaveTextContent('Onde mais trava: Ativo no site −383 produtos');
    expect(xbz).toHaveTextContent('4.453');
    expect(screen.getByRole('link', { name: 'ver lista' })).toHaveAttribute(
      'href',
      '/admin/produtos-sem-foto',
    );
    expect(screen.getByRole('region', { name: 'Funil Spot' })).toHaveTextContent(
      'Nenhuma perda entre os estágios.',
    );
  });
});
