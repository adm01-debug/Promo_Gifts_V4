/**
 * Prova de render da reordenação de colunas: o wrapper monta uma coluna por id,
 * oferece a alça de arrastar e a store persiste a nova ordem.
 */
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SortableColumnWrapper } from '../SortableColumnWrapper';
import { useComparisonStore } from '@/stores/useComparisonStore';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('SortableColumnWrapper', () => {
  it('renderiza uma coluna por id, cada uma com alça de arrastar', () => {
    render(
      <SortableColumnWrapper ids={['a', 'b', 'c']} onReorder={() => {}}>
        {(id) => <div>coluna {id}</div>}
      </SortableColumnWrapper>,
    );
    expect(screen.getByText('coluna a')).toBeTruthy();
    expect(screen.getByText('coluna c')).toBeTruthy();
    expect(screen.getAllByLabelText('Reordenar coluna')).toHaveLength(3);
  });

  it('mostra a alça no foco por teclado e em telas sem hover', () => {
    render(
      <SortableColumnWrapper ids={['a']} onReorder={() => {}}>
        {(id) => <div>coluna {id}</div>}
      </SortableColumnWrapper>,
    );
    const alca = screen.getByLabelText('Reordenar coluna');
    expect(alca.classList).toContain('focus-visible:opacity-100');
    expect(alca.classList).toContain('[@media(hover:none)]:opacity-100');
  });
});

describe('reorderCompare', () => {
  beforeEach(() => {
    useComparisonStore.getState().clearCompare();
    useComparisonStore.getState().addToCompare('p1');
    useComparisonStore.getState().addToCompare('p2');
    useComparisonStore.getState().addToCompare('p3');
  });

  it('aplica a nova ordem e persiste no localStorage', () => {
    useComparisonStore.getState().reorderCompare(['p3', 'p1', 'p2']);
    expect(useComparisonStore.getState().compareIds).toEqual(['p3', 'p1', 'p2']);
    const salvo = JSON.parse(localStorage.getItem('product-comparison') ?? '[]');
    expect(salvo.map((i: { productId: string }) => i.productId)).toEqual(['p3', 'p1', 'p2']);
  });

  it('ignora chave desconhecida e mantém no fim quem não foi citado', () => {
    useComparisonStore.getState().reorderCompare(['p2', 'inexistente']);
    expect(useComparisonStore.getState().compareIds).toEqual(['p2', 'p1', 'p3']);
  });

  it('não grava nada quando a ordem não muda', () => {
    localStorage.removeItem('product-comparison');
    useComparisonStore.getState().reorderCompare(['p1', 'p2', 'p3']);
    expect(localStorage.getItem('product-comparison')).toBeNull();
  });
});
