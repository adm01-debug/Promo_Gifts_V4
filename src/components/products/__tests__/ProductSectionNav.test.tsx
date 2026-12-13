/**
 * ProductSectionNav — teste de render (não textual): prova que a barra de seções
 * monta as abas, esconde-se com menos de duas e leva o leitor até a âncora.
 */
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductSectionNav } from '../ProductSectionNav';

const TABS = [
  { id: 'sec-descricao', label: 'Descrição' },
  { id: 'sec-semelhantes', label: 'Semelhantes' },
  { id: 'sec-historico', label: 'Histórico' },
];

function montarAncoras() {
  for (const t of TABS) {
    const el = document.createElement('div');
    el.id = t.id;
    document.body.appendChild(el);
  }
}

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  montarAncoras();
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('ProductSectionNav', () => {
  it('renderiza uma aba por seção', () => {
    render(<ProductSectionNav tabs={TABS} />);
    for (const t of TABS) {
      expect(screen.getByRole('button', { name: t.label })).toBeTruthy();
    }
  });

  it('não renderiza nada com menos de duas abas', () => {
    const { container } = render(<ProductSectionNav tabs={[TABS[0]]} />);
    expect(container.firstChild).toBeNull();
  });

  it('clicar na aba leva até a âncora correspondente', async () => {
    const user = userEvent.setup();
    render(<ProductSectionNav tabs={TABS} />);
    const alvo = document.getElementById('sec-historico')!;
    const scroll = vi.spyOn(alvo, 'scrollIntoView');
    await user.click(screen.getByRole('button', { name: 'Histórico' }));
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('a barra fica abaixo do cabeçalho fixo do produto', () => {
    render(<ProductSectionNav tabs={TABS} className="md:top-[max(var(--header-h,56px),3.5rem)]" />);
    const barra = screen.getByRole('button', { name: 'Descrição' }).parentElement!;
    expect(barra.className).toContain('sticky');
    expect(barra.className).toContain('md:top-[max(var(--header-h,56px),3.5rem)]');
  });
});
