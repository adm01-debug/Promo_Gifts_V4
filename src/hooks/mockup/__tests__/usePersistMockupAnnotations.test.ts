import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { update } = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => {
    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.eq = () => query;
    query.update = (payload: unknown) => {
      update(payload);
      return query;
    };
    query.single = () => Promise.resolve({ data: { area_config: { logoWidth: 4 } }, error: null });
    query.then = (ok: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(ok);
    return query;
  },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

import {
  usePersistMockupAnnotations,
  type MockupAnnotationRecord,
} from '../usePersistMockupAnnotations';

const note = { id: 'a1', x: 10, y: 20, text: 'subir 1 cm' };
const none: MockupAnnotationRecord[] = [];

function renderPersist() {
  return renderHook(
    (props: { annotations: MockupAnnotationRecord[]; imageUrl: string }) =>
      usePersistMockupAnnotations({ recordId: 'r1', userId: 'u1', ...props }),
    { initialProps: { annotations: none, imageUrl: 'img-1' } },
  );
}

describe('usePersistMockupAnnotations', () => {
  beforeEach(() => {
    update.mockClear();
  });

  it('grava a anotação feita depois de salvar e preserva o resto da área', async () => {
    const { rerender } = renderPersist();
    expect(update).not.toHaveBeenCalled();

    rerender({ annotations: [note], imageUrl: 'img-1' });
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        area_config: { logoWidth: 4, annotations: [note] },
      }),
    );

    rerender({ annotations: [], imageUrl: 'img-1' });
    await waitFor(() =>
      expect(update).toHaveBeenLastCalledWith({
        area_config: { logoWidth: 4, annotations: null },
      }),
    );
  });

  it('não leva a anotação de uma imagem para outra', () => {
    const { rerender } = renderPersist();
    const annotations = [note];
    rerender({ annotations, imageUrl: 'img-1' });
    update.mockClear();
    rerender({ annotations, imageUrl: 'img-2' });
    expect(update).not.toHaveBeenCalled();
  });
});
