/**
 * Testes do CategoryHealthPanel.
 *
 * Os números e as linhas abaixo são a saída real das RPCs em produção
 * (projeto doufsxqlfjyuvxuezpln, leitura de 2026-12-07):
 * `fn_categories_health_check()` devolve 10 verificações, todas PASS, e
 * `fn_audit_category_health()` devolve 413 categorias — 201 ativas,
 * 141 vazias, 43 tags institucionais e 28 nós de navegação.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CategoryHealthPanel, checkFalhou, resumirCategorias } from '../CategoryHealthPanel';
import type {
  CategoryHealthRow,
  CategoryStructuralCheck,
} from '@/hooks/products/useCategoryHealth';

const mockUseCategoryHealth = vi.fn();
vi.mock('@/hooks/products/useCategoryHealth', () => ({
  useCategoryHealth: () => mockUseCategoryHealth(),
}));

const CHECKS: CategoryStructuralCheck[] = [
  {
    check_id: 1,
    check_name: 'orphaned_parent_id',
    result: 'PASS',
    details: 'Nenhum órfão encontrado',
    affected_rows: 0,
  },
  {
    check_id: 5,
    check_name: 'closure_table_sync',
    result: 'PASS',
    details: 'Real pairs: 1014 | Stored: 1014 ✓ sincronizado',
    affected_rows: 0,
  },
  {
    check_id: 9,
    check_name: 'circular_references',
    result: 'PASS',
    details: 'Nenhuma referência circular detectada',
    affected_rows: 0,
  },
];

const CATEGORIAS: CategoryHealthRow[] = [
  {
    categoria_id: 'fdd69b29-13dc-4fdb-a35f-a046eb1d96f1',
    categoria_nome: 'Alimentos',
    nivel: 2,
    tipo: 'vazia',
    produtos_main: 0,
    produtos_pca: 0,
    descendentes: 0,
    acao_recomendada:
      'revisar — categoria vazia: popular com produtos ou ocultar (is_visible=false)',
  },
  {
    categoria_id: 'f6117db4-9911-47a8-bf40-268db6562f15',
    categoria_nome: 'Bebedouro | Pet',
    nivel: 2,
    tipo: 'vazia',
    produtos_main: 0,
    produtos_pca: 0,
    descendentes: 0,
    acao_recomendada:
      'revisar — categoria vazia: popular com produtos ou ocultar (is_visible=false)',
  },
  {
    categoria_id: '11111111-1111-4111-8111-111111111111',
    categoria_nome: 'Canecas',
    nivel: 2,
    tipo: 'ativa',
    produtos_main: 412,
    produtos_pca: 0,
    descendentes: 3,
    acao_recomendada: 'ok — categoria ativa com produtos',
  },
  {
    categoria_id: '22222222-2222-4222-8222-222222222222',
    categoria_nome: 'Linha Eco',
    nivel: 1,
    tipo: 'tag_institucional',
    produtos_main: 0,
    produtos_pca: 120,
    descendentes: 0,
    acao_recomendada: 'ok — categoria de tag institucional, manter visível',
  },
];

function estado(overrides: Record<string, unknown> = {}) {
  return {
    checks: CHECKS,
    categorias: CATEGORIAS,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe('checkFalhou', () => {
  it('considera PASS como aprovado, qualquer outra coisa como falha', () => {
    expect(checkFalhou(CHECKS[0])).toBe(false);
    expect(checkFalhou({ ...CHECKS[0], result: 'FAIL' })).toBe(true);
    expect(checkFalhou({ ...CHECKS[0], result: null })).toBe(true);
  });
});

describe('resumirCategorias', () => {
  it('conta por tipo e põe as vazias na frente', () => {
    const resumo = resumirCategorias(CATEGORIAS);
    expect(resumo.total).toBe(4);
    expect(resumo.porTipo.vazia).toBe(2);
    expect(resumo.porTipo.ativa).toBe(1);
    expect(resumo.tipos[0]).toBe('vazia');
  });

  it('conta como sem produto quem está zerado nos dois catálogos', () => {
    // "Linha Eco" tem 0 no main mas 120 no PCA: não entra.
    expect(resumirCategorias(CATEGORIAS).semProduto).toBe(2);
  });

  it('não quebra com lista vazia', () => {
    const resumo = resumirCategorias([]);
    expect(resumo.total).toBe(0);
    expect(resumo.tipos).toEqual([]);
  });
});

describe('CategoryHealthPanel', () => {
  beforeEach(() => {
    mockUseCategoryHealth.mockReset();
  });

  it('declara a estrutura íntegra quando todas as verificações passam', () => {
    mockUseCategoryHealth.mockReturnValue(estado());
    render(<CategoryHealthPanel />);
    expect(screen.getByTestId('saude-estrutura')).toHaveTextContent('Estrutura íntegra');
    expect(screen.queryByTestId('saude-falhas')).toBeNull();
  });

  it('lista as verificações que falharam, com o número de linhas afetadas', () => {
    mockUseCategoryHealth.mockReturnValue(
      estado({
        checks: [
          CHECKS[0],
          {
            check_id: 7,
            check_name: 'duplicate_slugs',
            result: 'FAIL',
            details: '3 slugs repetidos',
            affected_rows: 3,
          },
        ],
      }),
    );
    render(<CategoryHealthPanel />);
    expect(screen.getByTestId('saude-estrutura')).toHaveTextContent('1 de 2 verificações falharam');
    const falhas = screen.getByTestId('saude-falhas');
    expect(within(falhas).getByText('duplicate_slugs')).toBeInTheDocument();
    expect(within(falhas).getByText('3 linha(s)')).toBeInTheDocument();
  });

  it('mostra o total auditado e alerta sobre as categorias vazias', () => {
    mockUseCategoryHealth.mockReturnValue(estado());
    render(<CategoryHealthPanel />);
    expect(screen.getByTestId('saude-total')).toHaveTextContent('4 categorias auditadas');
    expect(screen.getByTestId('saude-alerta-vazias')).toHaveTextContent('2 categorias');
  });

  it('esconde o alerta quando não há categoria vazia', () => {
    mockUseCategoryHealth.mockReturnValue(
      estado({ categorias: CATEGORIAS.filter((c) => c.tipo !== 'vazia') }),
    );
    render(<CategoryHealthPanel />);
    expect(screen.queryByTestId('saude-alerta-vazias')).toBeNull();
  });

  it('lista cada categoria com produtos somados e ação recomendada', () => {
    mockUseCategoryHealth.mockReturnValue(estado());
    const tabela = render(<CategoryHealthPanel />).getByTestId('saude-rows');
    expect(within(tabela).getByText('Canecas')).toBeInTheDocument();
    expect(within(tabela).getByText('412')).toBeInTheDocument();
    expect(within(tabela).getByText('ok — categoria ativa com produtos')).toBeInTheDocument();
    // Linha Eco: 0 no main + 120 no PCA = 120
    expect(within(tabela).getByText('120')).toBeInTheDocument();
  });

  it('filtra por nome da categoria', () => {
    mockUseCategoryHealth.mockReturnValue(estado());
    render(<CategoryHealthPanel />);
    fireEvent.change(screen.getByTestId('saude-busca'), { target: { value: 'caneca' } });
    const tabela = screen.getByTestId('saude-rows');
    expect(within(tabela).getByText('Canecas')).toBeInTheDocument();
    expect(within(tabela).queryByText('Alimentos')).toBeNull();
  });

  it('filtra pelo chip de tipo', () => {
    mockUseCategoryHealth.mockReturnValue(estado());
    render(<CategoryHealthPanel />);
    fireEvent.click(screen.getByRole('button', { name: /vazia: 2/i }));
    const tabela = screen.getByTestId('saude-rows');
    expect(within(tabela).getByText('Alimentos')).toBeInTheDocument();
    expect(within(tabela).queryByText('Canecas')).toBeNull();
  });

  it('avisa quando o filtro não devolve nada', () => {
    mockUseCategoryHealth.mockReturnValue(estado());
    render(<CategoryHealthPanel />);
    fireEvent.change(screen.getByTestId('saude-busca'), { target: { value: 'zzzz' } });
    expect(screen.getByTestId('saude-sem-resultado')).toBeInTheDocument();
  });

  it('mostra erro com botão de tentar de novo', () => {
    const refetch = vi.fn();
    mockUseCategoryHealth.mockReturnValue(
      estado({ error: new Error('permission denied for function'), refetch }),
    );
    render(<CategoryHealthPanel />);
    fireEvent.click(screen.getByTestId('saude-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mockUseCategoryHealth.mockReturnValue(estado({ isLoading: true }));
    render(<CategoryHealthPanel />);
    expect(screen.getByTestId('saude-loading')).toBeInTheDocument();
  });

  it('mostra estado vazio quando a auditoria não devolve nada', () => {
    mockUseCategoryHealth.mockReturnValue(estado({ checks: [], categorias: [] }));
    render(<CategoryHealthPanel />);
    expect(screen.getByTestId('saude-empty')).toBeInTheDocument();
  });
});
