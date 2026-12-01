/**
 * Regressão: as sentinelas do FocusTrap (tabIndex=0) entravam na própria lista de focáveis.
 * focusFirst() focava a sentinela inicial → onFocus=focusLast → sentinela final →
 * onFocus=focusFirst → … recursão síncrona ("Maximum call stack size exceeded") em
 * /montar-kit (KitOnboardingTour) e na busca por voz.
 *
 * jsdom não calcula layout (offsetParent sempre null), o que escondia o bug: aqui o
 * offsetParent é simulado como no navegador.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { render } from '@testing-library/react';
import { FocusTrap } from '@/components/ui/FocusTrap';

let restore: (() => void) | undefined;

beforeAll(() => {
  const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get() {
      return this.isConnected ? document.body : null;
    },
  });
  restore = () => {
    if (desc) Object.defineProperty(HTMLElement.prototype, 'offsetParent', desc);
  };
});

afterAll(() => restore?.());

describe('FocusTrap', () => {
  it('autoFocus foca o primeiro elemento real, sem laço entre sentinelas', () => {
    const { getByRole } = render(
      <FocusTrap active autoFocus>
        <button type="button">Primeiro</button>
        <button type="button">Último</button>
      </FocusTrap>,
    );
    expect(document.activeElement).toBe(getByRole('button', { name: 'Primeiro' }));
  });

  it('foco na sentinela final volta ao primeiro elemento real', () => {
    const { getByRole, container } = render(
      <FocusTrap active autoFocus={false}>
        <button type="button">Primeiro</button>
        <button type="button">Último</button>
      </FocusTrap>,
    );
    const sentinels = container.querySelectorAll<HTMLElement>('[data-focus-sentinel]');
    expect(sentinels).toHaveLength(2);
    sentinels[1].focus();
    expect(document.activeElement).toBe(getByRole('button', { name: 'Primeiro' }));
    sentinels[0].focus();
    expect(document.activeElement).toBe(getByRole('button', { name: 'Último' }));
  });

  it('sem filhos focáveis não entra em laço', () => {
    expect(() =>
      render(
        <FocusTrap active autoFocus>
          <p>sem botões</p>
        </FocusTrap>,
      ),
    ).not.toThrow();
  });
});
