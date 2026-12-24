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
import { act, render } from '@testing-library/react';
import { useState } from 'react';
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

  it('duas armadilhas disjuntas ativas não disputam o foco em laço', () => {
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => errors.push(e.error);
    window.addEventListener('error', onError);
    const { getByRole } = render(
      <>
        <button type="button">Fora</button>
        <FocusTrap active autoFocus={false}>
          <button type="button">Sidebar</button>
        </FocusTrap>
        <FocusTrap active autoFocus>
          <button type="button">Voz</button>
        </FocusTrap>
      </>,
    );
    getByRole('button', { name: 'Voz' }).focus();
    getByRole('button', { name: 'Sidebar' }).focus();
    getByRole('button', { name: 'Fora' }).focus();
    window.removeEventListener('error', onError);
    expect(errors).toHaveLength(0);
    expect(['Sidebar', 'Voz']).toContain(document.activeElement?.textContent);
  });

  it('armadilha aninhada continua prendendo o foco na interna', () => {
    const { getByRole } = render(
      <FocusTrap active autoFocus={false}>
        <button type="button">Externo</button>
        <FocusTrap active autoFocus>
          <button type="button">Interno</button>
        </FocusTrap>
      </FocusTrap>,
    );
    getByRole('button', { name: 'Externo' }).focus();
    expect(document.activeElement).toBe(getByRole('button', { name: 'Interno' }));
  });

  it('returnFocus devolve o foco ao desativar sem desmontar', () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOn((v) => !v)}>
            Gatilho
          </button>
          <FocusTrap active={on} autoFocus returnFocus>
            <button type="button">Dentro</button>
          </FocusTrap>
        </>
      );
    }
    const { getByRole } = render(<Harness />);
    const trigger = getByRole('button', { name: 'Gatilho' });
    trigger.focus();
    act(() => trigger.click());
    expect(document.activeElement).toBe(getByRole('button', { name: 'Dentro' }));
    act(() => trigger.click());
    expect(document.activeElement).toBe(trigger);
  });
});
