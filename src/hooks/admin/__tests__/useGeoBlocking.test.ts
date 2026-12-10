/**
 * L904: a linha `geo_blocking` pode nao existir em security_settings. O hook
 * precisa avisar (em vez de mostrar o padrao como se estivesse configurado) e
 * o primeiro salvamento precisa criar a linha — UPDATE em linha ausente
 * afetaria 0 linhas e "salvaria" sem gravar nada.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const fromMock = vi.fn();
const untypedFromMock = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'admin-1' } }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => fromMock(...args) },
}));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: (...args: unknown[]) => untypedFromMock(...args),
}));

import { useGeoBlocking } from '../useGeoBlocking';

const MISSING =
  'A configuracao "geo_blocking" nao existe em security_settings: a tela mostra o padrao e nada e salvo.';

function mockCountries(rows: unknown[] = []) {
  untypedFromMock.mockReturnValue({
    select: () => ({ order: () => Promise.resolve({ data: rows, error: null }) }),
  });
}

function mockSettingsRead(value: unknown) {
  fromMock.mockImplementation((table: string) => {
    if (table !== 'security_settings') throw new Error(`tabela inesperada: ${table}`);
    return {
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: value, error: null }) }) }),
      upsert: vi.fn(() => ({
        select: () => Promise.resolve({ data: [{ setting_key: 'geo_blocking' }], error: null }),
      })),
    };
  });
}

beforeEach(() => {
  fromMock.mockReset();
  untypedFromMock.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      json: () => Promise.resolve({ country_code: 'BR', country_name: 'Brazil' }),
    }),
  );
});

describe('useGeoBlocking', () => {
  it('avisa quando a configuracao geo_blocking nao existe', async () => {
    mockCountries();
    mockSettingsRead(null);

    const { result } = renderHook(() => useGeoBlocking());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBe(MISSING);
    expect(result.current.settings).toEqual({ enabled: false, mode: 'whitelist' });
  });

  it('cria a linha no primeiro salvamento (upsert) e limpa o aviso', async () => {
    mockCountries();
    const upsert = vi.fn(() => ({
      select: () => Promise.resolve({ data: [{ setting_key: 'geo_blocking' }], error: null }),
    }));
    fromMock.mockImplementation(() => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }),
      upsert,
    }));

    const { result } = renderHook(() => useGeoBlocking());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBe(MISSING);

    let outcome: { success: boolean } | undefined;
    await act(async () => {
      outcome = await result.current.toggleEnabled(true);
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ setting_key: 'geo_blocking', setting_value: { enabled: true, mode: 'whitelist' } }),
      { onConflict: 'setting_key' },
    );
    expect(outcome).toEqual({ success: true });
    expect(result.current.settings.enabled).toBe(true);
    expect(result.current.loadError).toBeNull();
  });
});
