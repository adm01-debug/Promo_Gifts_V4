import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PagesRail } from '../PagesRail';
import { paginateMagazine } from '../../pagination';
import { buildMockMagazine } from '../../templates-gallery/mockMagazine';

vi.mock('../MagazinePageRenderer', () => ({ MagazinePageRenderer: () => <div /> }));

describe('PagesRail — criação e menu de páginas', () => {
  it('cria uma seção e entrega a ordem estruturada para gravar', async () => {
    const user = userEvent.setup();
    const magazine = buildMockMagazine('editorial-vogue');
    const onPageOrderChange = vi.fn();
    render(
      <PagesRail
        magazine={magazine}
        pages={paginateMagazine(magazine)}
        activeIdx={0}
        onSelect={vi.fn()}
        onPageOrderChange={onPageOrderChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Nova página' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Seção' }));

    expect(onPageOrderChange).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 2,
        pages: expect.arrayContaining([expect.objectContaining({ title: 'Nova seção' })]),
      }),
    );
  });

  it('sem permissão de editar não oferece criação nem menu', () => {
    const magazine = buildMockMagazine('editorial-vogue');
    render(
      <PagesRail
        magazine={magazine}
        pages={paginateMagazine(magazine)}
        activeIdx={0}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Nova página' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Opções da página/ })).not.toBeInTheDocument();
  });
});
