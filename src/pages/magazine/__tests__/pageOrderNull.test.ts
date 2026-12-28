import { describe, it, expect } from 'vitest';
import type { Magazine } from '@/types/magazine';
import { paginateMagazine, reorderStructuredPageItems } from '../pagination';

const revista = {
  id: 'm1',
  templateId: 'editorial-vogue',
  content: {},
  items: [
    { id: 'b', position: 1 },
    { id: 'a', position: 0 },
  ],
  pageOrder: null,
} as unknown as Magazine;

describe('revista com page_order === null', () => {
  it('pagina automaticamente: capa, produtos na ordem da posição e contracapa', () => {
    const pages = paginateMagazine(revista);

    expect(pages.map((p) => p.kind)[0]).toBe('cover');
    expect(pages.at(-1)?.kind).toBe('back-cover');
    expect(pages.flatMap((p) => p.items.map((i) => i.id))).toEqual(['a', 'b']);
  });

  it('não inventa uma estrutura de páginas ao reordenar os itens', () => {
    expect(reorderStructuredPageItems(revista, ['b', 'a'])).toBeNull();
  });
});
