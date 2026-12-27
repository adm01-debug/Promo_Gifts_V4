import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { useKitLibraryParams } from '@/hooks/kit-library/useKitLibraryParams';
import { paginateKits } from '@/components/kit-library/KitLibraryPagination';

const wrapperAt =
  (url: string) =>
  ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  );

const useHarness = () => ({ library: useKitLibraryParams(), location: useLocation() });

describe('filtros da biblioteca de kits na URL', () => {
  it('lê os filtros gravados e ignora valor desconhecido', () => {
    const { result } = renderHook(useHarness, {
      wrapper: wrapperAt('/meus-kits?q=onboarding&status=draft&sort=xyz&page=3'),
    });

    expect(result.current.library.search).toBe('onboarding');
    expect(result.current.library.statusFilter).toBe('draft');
    expect(result.current.library.sort).toBe('recent');
    expect(result.current.library.page).toBe(3);
  });

  it('grava o filtro na URL e volta para a primeira página', () => {
    const { result } = renderHook(useHarness, { wrapper: wrapperAt('/meus-kits?page=3') });

    act(() => result.current.library.setStatusFilter('ready'));

    expect(result.current.location.search).toBe('?status=ready');
  });

  it('pagina a lista e prende a página no intervalo', () => {
    const kits = Array.from({ length: 30 }, (_, index) => index);

    expect(paginateKits(kits, 1).items).toHaveLength(24);
    expect(paginateKits(kits, 9)).toMatchObject({ current: 2, pages: 2 });
    expect(paginateKits([], 1)).toMatchObject({ current: 1, pages: 1 });
  });
});
