import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MagicUpBatchGenerationPanel } from '../MagicUpBatchGenerationPanel';
import { BATCH_PRESETS } from '@/pages/magic-up/magicUpStrategy';

const variants = BATCH_PRESETS[0]?.variants ?? [];
const retry = () => screen.queryByRole('button', { name: 'Repetir as que falharam' });

function setup(status: 'done' | 'failed', running = false) {
  const onRunQueue = vi.fn();
  render(
    <MagicUpBatchGenerationPanel
      queue={variants.map((variant, index) => ({
        ...variant,
        status: index === 0 ? status : 'done',
      }))}
      running={running}
      canGenerate
      onSetQueue={vi.fn()}
      onRunQueue={onRunQueue}
      onClearQueue={vi.fn()}
    />,
  );
  return onRunQueue;
}

describe('MagicUpBatchGenerationPanel — repetir falhas', () => {
  it('com falha na fila oferece repetir só as que falharam', () => {
    const onRunQueue = setup('failed');
    fireEvent.click(screen.getByRole('button', { name: 'Repetir as que falharam' }));
    expect(onRunQueue).toHaveBeenCalledWith('failed');
  });

  it('a fila inteira continua sendo executada sem filtro', () => {
    const onRunQueue = setup('failed');
    fireEvent.click(screen.getByRole('button', { name: /Executar fila local/ }));
    expect(onRunQueue).toHaveBeenCalledWith();
  });

  it.each([
    ['sem falha', 'done' as const, false],
    ['com a fila rodando', 'failed' as const, true],
  ])('%s não oferece repetir', (_caso, status, running) => {
    setup(status, running);
    expect(retry()).toBeNull();
  });
});
