/**
 * Dados reais de produção (doufsxqlfjyuvxuezpln, 2026-12-07):
 * `v_tags_public` com 88 tags (45 com usage_count = 0) e `v_product_tags_public`
 * com 50.634 vínculos; a soma de usage_count é 51.011, ou seja 377 a mais.
 * As tags abaixo são rows reais.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CatalogTagsAuditPanel, resumirTags } from '../CatalogTagsAuditPanel';
import type { CatalogTagRow } from '@/hooks/products/useCatalogTags';

const mockHook = vi.fn();
vi.mock('@/hooks/products/useCatalogTags', () => ({
  useCatalogTags: () => mockHook(),
}));

const TAGS: CatalogTagRow[] = [
  {
    id: '146acb8d-fedf-496a-a2a4-c19ac5db2e96',
    name: 'Pronta Entrega',
    slug: 'pronta-entrega',
    color_hex: '#22C55E',
    description: null,
    usage_count: 5937,
  },
  {
    id: '3b3ee908-143a-41ce-a7b8-cd460c0d8d49',
    name: 'Econômico',
    slug: 'economico',
    color_hex: '#14b8a6',
    description: null,
    usage_count: 4348,
  },
  {
    id: '17079d7b-1dbb-4301-8461-246df1a16ebe',
    name: 'Sustentável',
    slug: 'sustentavel',
    color_hex: '#22c55e',
    description: null,
    usage_count: 2870,
  },
  {
    id: 'tag-vazia-1',
    name: 'Tag Vazia',
    slug: 'tag-vazia',
    color_hex: '#999999',
    description: null,
    usage_count: 0,
  },
];

function hookResult(over: Record<string, unknown> = {}) {
  return {
    tags: TAGS,
    vinculosReais: 13000,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  mockHook.mockReset();
});

describe('CatalogTagsAuditPanel', () => {
  it('lista as tags com total e vínculos reais', () => {
    mockHook.mockReturnValue(hookResult());
    render(<CatalogTagsAuditPanel />);
    expect(screen.getByTestId('catalog-tags-audit-panel')).toBeInTheDocument();
    expect(screen.getByTestId('tags-total')).toHaveTextContent('4 tags');
    expect(screen.getByText('Pronta Entrega')).toBeInTheDocument();
  });

  it('conta as tags sem produto', () => {
    mockHook.mockReturnValue(hookResult());
    render(<CatalogTagsAuditPanel />);
    expect(screen.getByTestId('tags-sem-produto')).toHaveTextContent('1');
    expect(screen.getByTestId('tags-sem-produto')).toHaveTextContent('25%');
  });

  it('alerta quando o contador passa dos vínculos reais', () => {
    mockHook.mockReturnValue(hookResult());
    render(<CatalogTagsAuditPanel />);
    // 5937 + 4348 + 2870 + 0 = 13155 contra 13000 reais => +155
    expect(screen.getByTestId('tags-inflado')).toHaveTextContent('+155');
    expect(screen.getByTestId('tags-alerta-contador')).toBeInTheDocument();
  });

  it('não alerta quando o contador bate', () => {
    mockHook.mockReturnValue(hookResult({ vinculosReais: 13155 }));
    render(<CatalogTagsAuditPanel />);
    expect(screen.getByTestId('tags-inflado')).toHaveTextContent('0');
    expect(screen.queryByTestId('tags-alerta-contador')).not.toBeInTheDocument();
  });

  it('mostra erro com botão de retry', () => {
    mockHook.mockReturnValue(hookResult({ error: new Error('permission denied'), tags: [] }));
    render(<CatalogTagsAuditPanel />);
    expect(screen.getByTestId('tags-retry')).toBeInTheDocument();
  });

  it('mostra skeleton enquanto carrega', () => {
    mockHook.mockReturnValue(hookResult({ isLoading: true, tags: [] }));
    render(<CatalogTagsAuditPanel />);
    expect(screen.getByTestId('tags-loading')).toBeInTheDocument();
  });

  it('mostra estado vazio sem tag cadastrada', () => {
    mockHook.mockReturnValue(hookResult({ tags: [], vinculosReais: 0 }));
    render(<CatalogTagsAuditPanel />);
    expect(screen.getByTestId('tags-empty')).toBeInTheDocument();
  });
});

describe('resumirTags', () => {
  it('usa os números reais de produção', () => {
    const tags: CatalogTagRow[] = [
      ...Array.from({ length: 43 }, (_, i) => ({
        id: `cheia-${i}`,
        name: `Cheia ${i}`,
        slug: `cheia-${i}`,
        color_hex: null,
        description: null,
        usage_count: i === 0 ? 51011 - 42 : 1,
      })),
      ...Array.from({ length: 45 }, (_, i) => ({
        id: `vazia-${i}`,
        name: `Vazia ${i}`,
        slug: `vazia-${i}`,
        color_hex: null,
        description: null,
        usage_count: 0,
      })),
    ];
    const resumo = resumirTags(tags, 50634);
    expect(resumo.total).toBe(88);
    expect(resumo.semProduto).toBe(45);
    expect(resumo.pctSemProduto).toBe(51.1);
    expect(resumo.somaContador).toBe(51011);
    expect(resumo.inflado).toBe(377);
  });

  it('trata usage_count nulo como zero', () => {
    const resumo = resumirTags(
      [{ id: 'a', name: 'A', slug: 'a', color_hex: null, description: null, usage_count: null }],
      0,
    );
    expect(resumo.semProduto).toBe(1);
    expect(resumo.somaContador).toBe(0);
    expect(resumo.inflado).toBe(0);
  });

  it('não divide por zero sem tag', () => {
    const resumo = resumirTags([], 0);
    expect(resumo.pctSemProduto).toBe(0);
  });
});
