import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { reportEditorStep } from '../../utils/editorStepStore';
import { MagazineErrorBoundary } from '../MagazineErrorBoundary';

const trackReactError = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telemetry/magazineMetrics', () => ({ trackReactError }));

function Quebra(): never {
  throw new Error('falhou');
}

const abrir = (magazineId: string) =>
  render(
    <MagazineErrorBoundary magazineId={magazineId}>
      <Quebra />
    </MagazineErrorBoundary>,
  );

describe('MagazineErrorBoundary: etapa no relatório', () => {
  it('marca a etapa do editor daquela revista e não a de outra', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    reportEditorStep('rev-1', 'design');

    abrir('rev-1');
    expect(trackReactError).toHaveBeenLastCalledWith(
      expect.any(Error),
      expect.objectContaining({ step: 'design' }),
    );

    abrir('rev-2');
    expect(trackReactError).toHaveBeenLastCalledWith(
      expect.any(Error),
      expect.objectContaining({ step: undefined }),
    );
    vi.restoreAllMocks();
  });
});
