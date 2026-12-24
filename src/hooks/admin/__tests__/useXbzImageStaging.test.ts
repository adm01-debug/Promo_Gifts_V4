/**
 * Contagem da esteira XBZ: uma consulta `head` por status e total somado.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const eqMock = vi.fn();
const selectMock = vi.fn((..._args: unknown[]) => ({ eq: eqMock }));
const fromMock = vi.fn((..._args: unknown[]) => ({ select: selectMock }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => fromMock(...args) },
}));

import {
  XBZ_STAGING_STATUSES,
  buildXbzStagingCounts,
  fetchXbzStagingCounts,
} from '../useXbzImageStaging';

beforeEach(() => {
  eqMock.mockReset();
  selectMock.mockClear();
  fromMock.mockClear();
});

describe('buildXbzStagingCounts', () => {
  it('soma o total dos 4 status', () => {
    expect(
      buildXbzStagingCounts({ pending: 802, uploading: 50, uploaded: 17772, error: 3 }),
    ).toEqual({ pending: 802, uploading: 50, uploaded: 17772, error: 3, total: 18627 });
  });
});

describe('fetchXbzStagingCounts', () => {
  it('consulta xbz_gallery_staging com count exact/head por status', async () => {
    const porStatus: Record<string, number> = { pending: 7, uploading: 2, uploaded: 40, error: 1 };
    eqMock.mockImplementation((_col: string, status: string) =>
      Promise.resolve({ count: porStatus[status], error: null }),
    );
    const r = await fetchXbzStagingCounts();
    expect(fromMock).toHaveBeenCalledWith('xbz_gallery_staging');
    expect(selectMock).toHaveBeenCalledWith('id', { count: 'exact', head: true });
    expect(eqMock).toHaveBeenCalledTimes(XBZ_STAGING_STATUSES.length);
    expect(r).toEqual({ pending: 7, uploading: 2, uploaded: 40, error: 1, total: 50 });
  });

  it('count nulo vira 0 e erro é propagado', async () => {
    eqMock.mockResolvedValue({ count: null, error: null });
    expect((await fetchXbzStagingCounts()).total).toBe(0);
    eqMock.mockResolvedValue({ count: null, error: new Error('rls') });
    await expect(fetchXbzStagingCounts()).rejects.toThrow('rls');
  });
});
