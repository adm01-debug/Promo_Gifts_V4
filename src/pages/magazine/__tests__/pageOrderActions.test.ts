import { describe, expect, it } from 'vitest';
import type { MagazinePageOrderV2 } from '@/types/magazine';
import {
  canMovePage,
  definitionIdOfPage,
  duplicatePage,
  insertPage,
  movePage,
  removePage,
} from '../pageOrderActions';

const order: MagazinePageOrderV2 = {
  version: 2,
  pages: [
    { id: 'capa', kind: 'cover' },
    { id: 'secao', kind: 'section', title: 'Copos' },
    { id: 'produtos', kind: 'products', itemIds: ['i1'] },
    { id: 'contato', kind: 'contact' },
  ],
};
const ids = (next: MagazinePageOrderV2 | null) => next?.pages.map((page) => page.id);

describe('pageOrderActions', () => {
  it('cria antes do contato ou depois da página escolhida', () => {
    expect(insertPage(order, 'section')?.pages[3]?.title).toBe('Nova seção');
    expect(insertPage(order, 'institutional', 'capa')?.pages[1]?.kind).toBe('institutional');
    expect(insertPage(order, 'section', 'contato')?.pages.at(-1)?.id).toBe('contato');
  });

  it('move só entre a capa e o fechamento', () => {
    expect(ids(movePage(order, 'produtos', -1))).toEqual(['capa', 'produtos', 'secao', 'contato']);
    expect(canMovePage(order, 'secao', -1)).toBe(false);
    expect(canMovePage(order, 'produtos', 1)).toBe(false);
    expect(movePage(order, 'capa', 1)).toBeNull();
  });

  it('duplica e exclui apenas seção e institucional', () => {
    expect(duplicatePage(order, 'secao')?.pages[2]?.title).toBe('Copos (cópia)');
    expect(ids(removePage(order, 'secao'))).toEqual(['capa', 'produtos', 'contato']);
    expect(removePage(order, 'produtos')).toBeNull();
    expect(duplicatePage(order, 'capa')).toBeNull();
  });

  it('liga a página renderizada à definição gravada', () => {
    expect(definitionIdOfPage('produtos-part-2')).toBe('produtos');
    expect(definitionIdOfPage(undefined)).toBeNull();
  });
});
