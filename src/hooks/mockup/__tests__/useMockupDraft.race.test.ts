/**
 * Testes de corrida (race) — useMockupDraft
 *
 * B F-10: clearDraft cancelava o timer do debounce, mas NÃO esperava um
 * saveToBackend já em voo. A gravação resolvia DEPOIS do delete e recriava a
 * linha em mockup_drafts — o rascunho reaparecia depois de limpo.
 *
 * O clear entra na MESMA cadeia de ordenação dos saves (saveSeqRef +
 * upsertChainRef) que o hook já usa entre saves, para que o delete seja sempre
 * a última escrita.
 *
 * Cobre:
 *   - clearDraft durante uma gravação em voo: nada persiste nem é restaurado
 *   - clearDraft antes do debounce disparar: nenhum save é enviado
 *   - save que começou antes do clear não grava depois dele (seq superado)
 */
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MockupDraftData } from '../useMockupDraft';

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-test-001' } }),
}));

const { mockUpsert, mockSelect, mockDelete, mockMaybeSingle, mockFrom } = vi.hoisted(() => {
  const _mockMaybeSingle = vi.fn();
  const _mockSelect = vi.fn(() => ({
    eq: vi.fn().mockReturnThis(),
    maybeSingle: _mockMaybeSingle,
  }));
  const _mockUpsert = vi.fn();
  const _mockDelete = vi.fn();
  const _mockFrom = vi.fn((table: string) => {
    if (table === 'mockup_drafts') {
      return { select: _mockSelect, upsert: _mockUpsert, delete: _mockDelete };
    }
    return {};
  });
  return {
    mockUpsert: _mockUpsert,
    mockSelect: _mockSelect,
    mockDelete: _mockDelete,
    mockMaybeSingle: _mockMaybeSingle,
    mockFrom: _mockFrom,
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mockFrom },
}));

const { mockUploadLogo } = vi.hoisted(() => ({ mockUploadLogo: vi.fn() }));
vi.mock('@/lib/mockup-draft-logos', async () => {
  const actual = (await vi.importActual('@/lib/mockup-draft-logos')) as Record<string, unknown>;
  return { ...actual, refreshMockupLogoPreviews: (values: unknown) => Promise.resolve(values) };
});
vi.mock('@/lib/mockup-storage', () => ({
  extractMockupStoragePath: () => null,
  resolveMockupAssetUrl: vi.fn((v) => Promise.resolve(v)), uploadLogoToStorage: mockUploadLogo }));

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn() },
}));

// ── Backend falso ─────────────────────────────────────────────────────────────
// Modela a linha de `mockup_drafts`: o upsert só "grava" quando o teste resolve
// o deferred; o delete grava a remoção quando a cadeia .eq().eq() roda. Assim o
// estado final de `backendRow` revela a ORDEM real das escritas — exatamente o
// que a corrida B F-10 decide.
let backendRow: Record<string, unknown> | null = null;
let resolveUpsert: ((value: { error: null }) => void) | undefined;

// ── Helpers ───────────────────────────────────────────────────────────────────

const T = '2026-06-01T10:00:00.000Z';

function makeDraft(updatedAt = T): MockupDraftData {
  return {
    productId: 'prod-1',
    productName: 'Caneca',
    techniqueId: 'tec-1',
    techniqueName: 'Serigrafia',
    clientId: 'cli-1',
    clientName: 'João',
    personalizationAreas: [
      {
        id: 'area-1',
        name: 'Frente',
        positionX: 50,
        positionY: 50,
        logoWidth: 10,
        logoHeight: 5,
        logoPreview: null,
      },
    ],
    updatedAt,
  };
}

function localKey(userId = 'user-test-001', draftKey = 'default') {
  return `mockup_draft_v1_${userId}_${draftKey}`;
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  backendRow = null;
  resolveUpsert = undefined;
  mockFrom.mockClear();
  mockUpsert.mockReset();
  mockSelect.mockClear();
  mockDelete.mockReset();
  mockMaybeSingle.mockReset();
  mockUploadLogo.mockReset();

  // upsert em voo: grava em backendRow apenas quando o teste resolver.
  mockUpsert.mockImplementation(
    (payload: Record<string, unknown>) =>
      new Promise<{ error: null }>((resolve) => {
        resolveUpsert = (value) => {
          backendRow = { ...payload };
          resolve(value);
        };
      }),
  );

  // delete: remove a linha no momento em que a cadeia .eq().eq() roda.
  mockDelete.mockImplementation(() => ({
    eq: () => ({
      eq: () => {
        backendRow = null;
        return Promise.resolve({ error: null });
      },
    }),
  }));

  // leitura: devolve o estado atual do backend falso.
  mockMaybeSingle.mockImplementation(() => Promise.resolve({ data: backendRow, error: null }));
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

// ── B F-10 ────────────────────────────────────────────────────────────────────
describe('clearDraft vs gravação em voo (B F-10)', () => {
  it('não deixa rascunho persistido nem restaurado quando o save resolve depois', async () => {
    const { useMockupDraft } = await import('../useMockupDraft');
    const { result } = renderHook(() => useMockupDraft());

    // 1. iniciar gravação: agenda e deixa o upsert em voo.
    act(() => {
      result.current.saveDraft(makeDraft());
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mockUpsert).toHaveBeenCalledTimes(1);

    // 2. limpar rascunho enquanto a gravação está em voo (ainda sem aguardar).
    let clearPromise: Promise<void> | undefined;
    act(() => {
      clearPromise = result.current.clearDraft();
    });
    // Deixa o microtask do clear rodar sem resolver o upsert em voo.
    await act(async () => {
      await Promise.resolve();
    });

    // Enquanto a gravação está em voo, o delete do backend NÃO pode ter rodado:
    // se rodasse agora, o upsert resolveria depois e recriaria a linha.
    expect(mockDelete).not.toHaveBeenCalled();

    // 3. deixar a gravação terminar e só então concluir o clear.
    await act(async () => {
      resolveUpsert?.({ error: null });
      await clearPromise;
    });

    // Nada persistido no backend (delete foi a última escrita) nem no localStorage.
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(backendRow).toBeNull();
    expect(localStorage.getItem(localKey())).toBeNull();

    // Nem restaurado: um load posterior não reencontra o rascunho.
    let restored: MockupDraftData | null | undefined;
    await act(async () => {
      restored = await result.current.loadDraft();
    });
    expect(restored).toBeNull();
  });

  it('o rascunho salvo enquanto o clear espera não é apagado junto', async () => {
    const { useMockupDraft } = await import('../useMockupDraft');
    const { result } = renderHook(() => useMockupDraft());

    act(() => {
      result.current.saveDraft(makeDraft());
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    let clearPromise: Promise<void> | undefined;
    act(() => {
      clearPromise = result.current.clearDraft();
    });
    act(() => {
      result.current.saveDraft(makeDraft('2026-06-02T10:00:00.000Z'));
    });
    await act(async () => {
      resolveUpsert?.({ error: null });
      await clearPromise;
    });

    expect(localStorage.getItem(localKey())).not.toBeNull();
  });

  it('quando o clear acontece antes do debounce, nenhum save é enviado', async () => {
    const { useMockupDraft } = await import('../useMockupDraft');
    const { result } = renderHook(() => useMockupDraft());

    act(() => {
      result.current.saveDraft(makeDraft());
    });

    await act(async () => {
      await result.current.clearDraft();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(mockUpsert).not.toHaveBeenCalled();
    expect(localStorage.getItem(localKey())).toBeNull();
  });

  it('save que subia a logo quando o clear entrou não grava depois do delete', async () => {
    // Upload lento: o save já disparou (timer), mas ainda não chegou ao upsert
    // quando o clear acontece — é o caso que o cancelamento do timer não cobre.
    let releaseUpload: ((url: string) => void) | undefined;
    mockUploadLogo.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          releaseUpload = resolve;
        }),
    );

    const { useMockupDraft } = await import('../useMockupDraft');
    const { result } = renderHook(() => useMockupDraft());

    const draftComLogo = makeDraft();
    draftComLogo.personalizationAreas[0].logoPreview = 'data:image/png;base64,AAAA';

    act(() => {
      result.current.saveDraft(draftComLogo);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mockUploadLogo).toHaveBeenCalledTimes(1);
    expect(mockUpsert).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.clearDraft();
    });

    // O save retoma depois do clear: foi superado, então não grava.
    await act(async () => {
      releaseUpload?.('https://storage.test/logo.png');
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(mockUpsert).not.toHaveBeenCalled();
    expect(backendRow).toBeNull();
    expect(localStorage.getItem(localKey())).toBeNull();
  });
});
