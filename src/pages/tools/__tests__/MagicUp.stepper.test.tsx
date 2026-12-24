import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MagicUp from '../MagicUp';

const scrollSpy = vi.fn();
const focusSpy = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/lib/feature-flags', () => ({ isFeatureEnabled: () => true }));
vi.mock('@/hooks/intelligence', () => ({
  useMagicUpState: () => ({
    step: 2,
    initialProductsLoaded: true,
    variations: [],
    history: [],
    selectedClient: null,
    selectedProduct: null,
    brief: { channel: 'Instagram', objective: 'Vendas', tone: 'Direto' },
  }),
}));

// Os painéis reais carregam dezenas de dependências; aqui basta o contrato dos
// âncoras que o stepper usa para rolar até a etapa.
vi.mock('@/pages/magic-up/MagicUpConfigPanel', () => ({
  MagicUpConfigPanel: () => (
    <div>
      <div id="magic-up-produto" tabIndex={-1} />
      <div id="magic-up-logo" tabIndex={-1} />
      <div id="magic-up-cenario" tabIndex={-1} />
    </div>
  ),
}));
vi.mock('@/pages/magic-up/MagicUpResultPanel', () => ({
  MagicUpResultPanel: () => <div id="magic-up-gerar" tabIndex={-1} />,
}));

beforeEach(() => {
  scrollSpy.mockClear();
  focusSpy.mockClear();
  Element.prototype.scrollIntoView = scrollSpy;
  HTMLElement.prototype.focus = focusSpy;
});

describe('MagicUp — barra de etapas', () => {
  it('expõe as quatro etapas como botões e marca a atual', () => {
    render(<MagicUp />);

    const buttons = screen.getAllByRole('button', { name: /^Etapa \d:/ });
    expect(buttons).toHaveLength(4);
    expect(buttons[1]).toHaveAttribute('aria-current', 'step');
    expect(buttons[0]).not.toHaveAttribute('aria-current');
  });

  it('clicar na etapa rola e foca o painel correspondente', () => {
    render(<MagicUp />);

    fireEvent.click(screen.getByRole('button', { name: 'Etapa 4: Gerar' }));

    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(focusSpy.mock.instances[0]).toBe(document.getElementById('magic-up-gerar'));
  });
});
