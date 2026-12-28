import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useMockupAreaRetry,
  type UseMockupAreaRetryParams,
} from '@/hooks/mockup/useMockupAreaRetry';

const generateMockupApi = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/mockup/mockupGenerationService', () => ({ generateMockupApi }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

const AREA = {
  id: 'a1',
  name: 'Frente',
  positionX: 50,
  positionY: 50,
  logoWidth: 5,
  logoHeight: 3,
  logoPreview: 'logo.png',
};

function params(projectResetCount: number): UseMockupAreaRetryParams {
  return {
    isGeneratingRef: { current: false },
    personalizationAreas: [AREA],
    getProductImage: () => 'produto.png',
    selectedTechnique: { id: 't', name: 'Silk', code: 'SIL' },
    selectedProduct: null,
    productDimensions: { widthCm: 10, heightCm: 10 },
    saveMockupToHistory: vi.fn().mockResolvedValue('rec-1'),
    savedProject: { projectResetCount, recordSave: vi.fn() },
    fetchHistory: vi.fn(),
    setGeneratedBatchMockups: vi.fn(),
    setGeneratedMockup: vi.fn(),
  };
}

describe('regerar uma área', () => {
  beforeEach(() => {
    generateMockupApi.mockReset();
  });

  it('marca o registro para a ficha, como na geração principal', async () => {
    generateMockupApi.mockResolvedValue({ singleUrl: 'nova.png', batchResults: [] });
    const props = params(0);
    const { result } = renderHook(() => useMockupAreaRetry(props));

    await act(() => result.current.retryArea('a1'));

    expect(props.savedProject.recordSave).toHaveBeenCalledWith('nova.png', AREA, 'rec-1');
  });

  it('descarta o resultado quando outro projeto foi aberto no meio', async () => {
    let finish: (value: unknown) => void = () => {};
    generateMockupApi.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const first = params(0);
    const { result, rerender } = renderHook((props) => useMockupAreaRetry(props), {
      initialProps: first,
    });

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.retryArea('a1');
    });
    expect(result.current.isBusy()).toBe(true);

    rerender({ ...first, savedProject: { ...first.savedProject, projectResetCount: 1 } });
    await act(async () => {
      finish({ singleUrl: 'velha.png', batchResults: [] });
      await pending;
    });

    expect(first.saveMockupToHistory).not.toHaveBeenCalled();
    expect(first.setGeneratedMockup).not.toHaveBeenCalled();
    expect(result.current.isBusy()).toBe(false);
  });
});
