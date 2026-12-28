import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const toastWarning = vi.hoisted(() =>
  vi.fn<(titulo: string, opcoes?: { description?: string }) => void>(),
);
vi.mock('sonner', () => ({ toast: { warning: toastWarning } }));
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), log: vi.fn() },
}));

const BASE = 'quote_builder_autosave';

/** Cada carga de módulo é uma aba: identidade e batimento próprios, mesmo localStorage. */
async function abrirAba() {
  vi.resetModules();
  const { useAutoSaveQuote } = await import('../useAutoSaveQuote');
  const slots = await import('../draftSlots');
  const montar = (nota: string | null) => {
    const onRestore = vi.fn<(dados: { nota: string }) => void>();
    const hook = renderHook(
      ({ texto }: { texto: string | null }) =>
        useAutoSaveQuote({
          enabled: texto !== null,
          restoreEnabled: true,
          data: { nota: texto ?? '' },
          onRestore,
          debounceMs: 100,
        }),
      { initialProps: { texto: nota } },
    );
    const digitar = (texto: string) => {
      hook.rerender({ texto });
      act(() => {
        vi.advanceTimersByTime(100);
      });
    };
    return { ...hook, onRestore, digitar };
  };
  return { montar, slots };
}

const notas = () =>
  Object.keys(localStorage)
    .filter((k) => k === BASE || k.startsWith(`${BASE}:`))
    .map((k) => JSON.parse(localStorage.getItem(k) ?? '{}').data.nota)
    .sort();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-27T12:00:00Z'));
  localStorage.clear();
  sessionStorage.clear();
  toastWarning.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('rascunho de orçamento novo por aba', () => {
  it('uma aba não sobrescreve o rascunho da outra', async () => {
    const abaA = await abrirAba();
    const abaB = await abrirAba();
    const a = abaA.montar(null);
    const b = abaB.montar(null);

    a.digitar('cliente A');
    b.digitar('cliente B');
    a.digitar('cliente A, item 2');

    expect(notas()).toEqual(['cliente A, item 2', 'cliente B']);
    expect(JSON.parse(localStorage.getItem(BASE) ?? '{}').data.nota).toBe('cliente A, item 2');
  });

  it('aba nova não copia rascunho aberto em outra aba, e avisa', async () => {
    const abaA = await abrirAba();
    abaA.montar(null).digitar('cliente A');

    const abaB = await abrirAba();
    const b = abaB.montar(null);

    expect(b.onRestore).not.toHaveBeenCalled();
    expect(toastWarning).toHaveBeenCalledTimes(1);
  });

  it('apagar numa aba não apaga o rascunho da outra', async () => {
    const abaA = await abrirAba();
    abaA.montar(null).digitar('cliente A');
    const abaB = await abrirAba();
    const b = abaB.montar(null);

    act(() => b.result.current.clearAutoSave());

    expect(notas()).toEqual(['cliente A']);
  });

  it('fechado o navegador, recupera o mais recente e avisa que há outro', async () => {
    const abaA = await abrirAba();
    const abaB = await abrirAba();
    abaA.montar(null).digitar('antigo');
    const segunda = abaB.montar(null);
    vi.setSystemTime(new Date('2026-12-27T12:05:00Z'));
    segunda.digitar('recente');
    window.dispatchEvent(new Event('pagehide'));
    sessionStorage.clear();
    toastWarning.mockClear();

    const depois = await abrirAba();
    const c = depois.montar(null);

    expect(c.onRestore).toHaveBeenCalledWith({ nota: 'recente' });
    expect(toastWarning).toHaveBeenCalledTimes(1);
    expect(notas()).toEqual(['antigo', 'recente']);
  });

  it('aba que morreu sem avisar libera o rascunho quando o batimento vence', async () => {
    const abaA = await abrirAba();
    abaA.montar(null).digitar('cliente A');
    vi.clearAllTimers();
    vi.setSystemTime(new Date('2026-12-27T13:00:00Z'));

    const depois = await abrirAba();

    expect(depois.montar(null).onRestore).toHaveBeenCalledWith({ nota: 'cliente A' });
  });

  it('um rascunho só: recupera sem aviso', async () => {
    const abaA = await abrirAba();
    abaA.montar(null).digitar('único');
    window.dispatchEvent(new Event('pagehide'));
    sessionStorage.clear();

    const depois = await abrirAba();

    expect(depois.montar(null).onRestore).toHaveBeenCalledWith({ nota: 'único' });
    expect(toastWarning).not.toHaveBeenCalled();
  });

  it('escolher o rascunho de outra aba faz uma cópia e preserva os dois', async () => {
    const abaA = await abrirAba();
    abaA.montar(null).digitar('cliente A');
    const abaB = await abrirAba();
    abaB.montar(null).digitar('cliente B');

    act(() => abaB.slots.escolherRascunho(BASE));

    expect(notas()).toEqual(['cliente A', 'cliente A', 'cliente B']);
  });

  it('escrita de fora na chave de uma aba aberta (simulador) muda o rascunho dela de chave', async () => {
    const abaA = await abrirAba();
    abaA.montar(null).digitar('cliente A');
    const antigo = localStorage.getItem(BASE);
    const doSimulador = JSON.stringify({
      version: 2,
      data: { nota: 'frete' },
      savedAt: '2026-12-27T12:01:00.000Z',
    });
    localStorage.setItem(BASE, doSimulador);
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: BASE, oldValue: antigo, newValue: doSimulador }),
      );
    });

    expect(notas()).toEqual(['cliente A', 'frete']);
    const abaB = await abrirAba();
    expect(abaB.montar(null).onRestore).toHaveBeenCalledWith({ nota: 'frete' });
  });
});
