/**
 * Ações sobre a ordem de páginas estruturadas, usadas pelo trilho de páginas.
 * Funções puras: devolvem a nova ordem ou `null` quando a ação não se aplica.
 */
import type { MagazinePageDefinition, MagazinePageOrderV2 } from '@/types/magazine';
import { createMagazinePageDefinition, isMagazinePageOrderV2 } from './pagination';

export type NewPageKind = 'institutional' | 'section';

/** Uma definição longa vira várias páginas renderizadas (`<id>-part-2`). */
export function definitionIdOfPage(pageId: string | undefined): string | null {
  return pageId ? pageId.replace(/-part-\d+$/, '') : null;
}

const isClosing = (page: MagazinePageDefinition) =>
  page.kind === 'contact' || page.kind === 'back-cover';

export const isEditablePage = (page: MagazinePageDefinition) =>
  page.kind === 'institutional' || page.kind === 'section';

function withPages(pages: MagazinePageDefinition[]): MagazinePageOrderV2 | null {
  const next = { version: 2 as const, pages };
  return isMagazinePageOrderV2(next) ? next : null;
}

/** Insere depois de `afterId`; sem ele (ou no fechamento), antes do contato. */
export function insertPage(
  order: MagazinePageOrderV2,
  kind: NewPageKind,
  afterId?: string | null,
): MagazinePageOrderV2 | null {
  const pages = [...order.pages];
  const closing = pages.findIndex(isClosing);
  const limit = closing < 0 ? pages.length : closing;
  const after = pages.findIndex((page) => page.id === afterId);
  pages.splice(
    after < 0 ? limit : Math.min(after + 1, limit),
    0,
    createMagazinePageDefinition(kind, {
      title: kind === 'institutional' ? 'Nova página institucional' : 'Nova seção',
    }),
  );
  return withPages(pages);
}

/** Capa e fechamento ficam nas pontas. */
export function canMovePage(order: MagazinePageOrderV2, id: string, delta: -1 | 1): boolean {
  const index = order.pages.findIndex((page) => page.id === id);
  const target = index + delta;
  return (
    index > 0 && index < order.pages.length - 1 && target > 0 && target < order.pages.length - 1
  );
}

export function movePage(
  order: MagazinePageOrderV2,
  id: string,
  delta: -1 | 1,
): MagazinePageOrderV2 | null {
  if (!canMovePage(order, id, delta)) return null;
  const index = order.pages.findIndex((page) => page.id === id);
  const moving = order.pages[index];
  if (!moving) return null;
  const pages = order.pages.filter((page) => page.id !== id);
  pages.splice(index + delta, 0, moving);
  return withPages(pages);
}

export function duplicatePage(order: MagazinePageOrderV2, id: string): MagazinePageOrderV2 | null {
  const index = order.pages.findIndex((page) => page.id === id);
  const source = order.pages[index];
  if (!source || !isEditablePage(source)) return null;
  const pages = [...order.pages];
  pages.splice(
    index + 1,
    0,
    createMagazinePageDefinition(source.kind, {
      ...source,
      id: undefined,
      title: source.title ? `${source.title} (cópia)`.slice(0, 120) : undefined,
    }),
  );
  return withPages(pages);
}

export function removePage(order: MagazinePageOrderV2, id: string): MagazinePageOrderV2 | null {
  const source = order.pages.find((page) => page.id === id);
  if (!source || !isEditablePage(source)) return null;
  return withPages(order.pages.filter((page) => page.id !== id));
}
