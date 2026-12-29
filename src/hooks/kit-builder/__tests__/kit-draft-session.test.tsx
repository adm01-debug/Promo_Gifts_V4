import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useKitBuilderPageState } from '../useKitBuilderPageState';
import type { KitItem } from '@/lib/kit-builder';

const m = vi.hoisted(() => ({
  persist: vi.fn(),
  save: vi.fn(),
  saving: false,
  rows: [] as unknown[],
  auth: { user: { id: 'u1' }, isSupervisorOrAbove: false },
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => m.auth }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('@/lib/kit-builder/persistence', async (importOriginal) => ({
  ...(await importOriginal()),
  persistCustomKitAtomically: m.persist,
}));
vi.mock('@/hooks/kit-builder/useCustomKitPersistence', () => ({
  useCustomKitPersistence: () => ({
    isSaving: m.saving,
    saveKit: m.save,
    savedKits: m.rows,
    isLoadingKits: false,
  }),
}));
vi.mock('@/hooks/kit-builder/useKitBuilderQueries', () => ({
  useKitBuilderQueries: () => ({
    availableBoxes: [],
    availableItems: [],
    completeBoxCatalog: [],
    completeItemCatalog: [],
    isLoadingBoxes: false,
    isLoadingItems: false,
    boxError: null,
    itemError: null,
    refetchBoxes: vi.fn(),
    refetchItems: vi.fn(),
    boxFilters: {},
    itemFilters: {},
    setBoxFilters: vi.fn(),
    setItemFilters: vi.fn(),
  }),
}));
vi.mock('@/hooks/kit-builder/useCustomKitsRealtime', () => ({ useCustomKitsRealtime: vi.fn() }));
vi.mock('@/hooks/kit-builder/useDuplicateKitDetector', () => ({
  useDuplicateKitDetector: vi.fn(),
}));
vi.mock('@/hooks/kit-builder/useTemplateSnapshot', () => ({ useTemplateSnapshot: vi.fn() }));
vi.mock('@/hooks/kit-builder/useKitOpenRevalidation', () => ({
  useKitOpenRevalidation: vi.fn(),
}));
vi.mock('@/pages/kit-builder/useKitBuilderQuote', () => ({
  useKitBuilderQuote: () => ({ handleAddToQuote: vi.fn(), isCreatingQuote: false }),
}));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

const item: KitItem = {
  id: 'p1',
  name: 'Caneta',
  sku: 'PEN',
  imageUrl: null,
  price: 5,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
  quantity: 1,
};

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'k1',
  user_id: 'u1',
  name: 'Kit antigo',
  kit_type: 'simples',
  box_data: null,
  items_data: [item],
  personalization_data: {
    box: { enabled: false },
    items: {},
    __draft: { version: 1, quoteClient: { client_id: 'c1', client_name: 'Cliente A' } },
  },
  kit_quantity: 2,
  color: '#3B82F6',
  icon: 'Package',
  tag: null,
  description: null,
  is_favorite: false,
  revision: 3,
  ...overrides,
});

const mount = (url: string) =>
  renderHook(() => useKitBuilderPageState(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    ),
  });

const tick = (ms = 5000) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  m.saving = false;
  m.rows = [row()];
  // O id devolvido muda por chamada: o mock fixo devolveria `k-novo` para o
  // kit aberto (`k1`) e para o kit novo, e o teste de reenvio nao distinguiria.
  m.persist
    .mockReset()
    .mockImplementation(async (args: { kitId?: string }) => ({
      id: args?.kitId ?? `k-novo-${m.persist.mock.calls.length}`,
      revision: 1,
    }));
  m.save.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Novo kit solta o kit salvo aberto', () => {
  it('o que se monta depois vira um kit novo, sem gravar por cima do antigo', async () => {
    const { result } = mount('/montar-kit?kit=k1');
    await tick(0);
    expect(result.current.state.currentKitId).toBe('k1');

    act(() => result.current.actions.resetKit());
    expect(result.current.state.currentKitId).toBeUndefined();
    expect(result.current.state.autoSavedKitId).toBeNull();
    expect(result.current.state.isLanding).toBe(false);
    expect(result.current.actions.canUndo).toBe(false);

    act(() => {
      result.current.actions.addItem(item);
    });
    await tick();

    expect(m.persist).toHaveBeenCalledTimes(1);
    expect(m.persist.mock.calls[0]?.[0]).toMatchObject({
      kitId: undefined,
      expectedRevision: null,
    });
  });

  it('resposta de salvamento manual que chega depois não religa o kit antigo', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    m.save.mockImplementation(() => new Promise((r) => (resolve = r)));
    const { result } = mount('/montar-kit?kit=k1');
    await tick(0);
    act(() => {
      void result.current.actions.handleSaveKit();
    });
    act(() => result.current.actions.resetKit());
    await act(async () => resolve({ id: 'k1', revision: 4 }));
    expect(result.current.state.currentKitId).toBeUndefined();
  });

  it('a origem do kit anterior não fica no kit vazio', async () => {
    const { result } = mount('/montar-kit?kit=k1&origin=ai');
    await tick(0);
    expect(result.current.state.kitState.origin).toBe('ai');
    act(() => result.current.actions.resetKit());
    expect(result.current.state.kitState.origin).toBeUndefined();
  });
});

describe('salvamento automático não perde edição', () => {
  it('edição feita durante o salvamento manual é gravada depois', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    m.save.mockImplementation(() => new Promise((r) => (resolve = r)));
    const { result } = mount('/montar-kit?kit=k1');
    await tick(0);
    act(() => {
      void result.current.actions.handleSaveKit();
    });
    act(() => result.current.actions.setKitName('Editado enquanto salvava'));
    await tick(100);
    await act(async () => resolve({ id: 'k1', revision: 4 }));
    await tick();

    expect(m.persist).toHaveBeenCalledTimes(1);
    expect(m.persist.mock.calls[0]?.[0]).toMatchObject({
      kitId: 'k1',
      expectedRevision: 4,
      payload: { name: 'Editado enquanto salvava' },
    });
  });

  it('confirmar a quantidade do rascunho grava, inclusive o que foi editado antes', async () => {
    m.rows = [row({ kit_quantity: null })];
    const { result } = mount('/montar-kit?kit=k1');
    await tick(0);
    act(() => result.current.actions.setKitName('Editado antes de confirmar'));
    await tick();
    expect(m.persist).not.toHaveBeenCalled();

    act(() => result.current.actions.setKitQuantity(1));
    await tick();

    expect(m.persist).toHaveBeenCalledTimes(1);
    expect(m.persist.mock.calls[0]?.[0]).toMatchObject({
      payload: { name: 'Editado antes de confirmar', kit_quantity: 1 },
    });
  });
});

describe('recuperar o rascunho fechado', () => {
  const unload = () => window.dispatchEvent(new Event('beforeunload'));

  it('devolve o cliente e o briefing que estavam na tela', async () => {
    const { result } = mount('/montar-kit?kit=k1');
    await tick(0);
    act(() => result.current.state.setQuoteClient({ client_id: 'c2', client_name: 'Cliente B' }));
    await tick(10);
    act(() => {
      unload();
    });
    const backup = result.current.actions.consumeUnloadBackup();
    act(() => result.current.state.setQuoteClient({ client_id: 'c1', client_name: 'Cliente A' }));
    if (!backup?.fullState) throw new Error('sem backup');
    const full = backup.fullState;
    act(() => result.current.actions.restoreFromBackup(full));
    expect(result.current.state.quoteClient).toMatchObject({ client_id: 'c2' });
  });

  it('reenvia a mesma operação do kit novo, sem criar um segundo kit', async () => {
    m.persist.mockImplementation(() => new Promise(() => undefined));
    const first = mount('/montar-kit');
    act(() => first.result.current.actions.startFlow('items-first', 'manual'));
    await tick(0);
    act(() => {
      first.result.current.actions.addItem(item);
    });
    await tick();
    expect(m.persist).toHaveBeenCalledTimes(1);
    const sent = m.persist.mock.calls[0]?.[0];
    act(() => {
      unload();
    });
    first.unmount();

    m.persist.mockReset().mockResolvedValue({ id: 'k-novo', revision: 1 });
    const second = mount('/montar-kit');
    const backup = second.result.current.actions.consumeUnloadBackup();
    if (!backup?.fullState) throw new Error('sem backup');
    const full = backup.fullState;
    act(() => {
      second.result.current.actions.startFlow('items-first', 'manual');
      second.result.current.actions.restoreFromBackup(full, 'items-first');
    });
    await tick();

    expect(m.persist.mock.calls[0]?.[0]).toMatchObject({ requestId: sent.requestId });
  });
});
