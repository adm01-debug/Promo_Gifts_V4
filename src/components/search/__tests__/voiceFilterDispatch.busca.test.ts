import { afterEach, describe, expect, it, vi } from 'vitest';
import { despacharFiltroDeVoz } from '../voiceFilterDispatch';

describe('despacharFiltroDeVoz', () => {
  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
  });

  it('filtro sem termo novo mantém a busca que já está no catálogo', () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/?search=caneta%20azul');
    const navigate = vi.fn();

    despacharFiltroDeVoz(
      { filters: { isKit: true } },
      { timers: new Set(), fecharOverlay: vi.fn(), setQuery: vi.fn(), setOpen: vi.fn(), navigate },
    );
    vi.runAllTimers();

    expect(navigate).toHaveBeenCalledWith('/?search=caneta%20azul');
  });
});
