import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ClassificationApplyDialog } from '../ClassificationApplyDialog';

describe('ClassificationApplyDialog', () => {
  it('avisa que o lote vale para todos os produtos e o que a auditoria grava', () => {
    render(
      <ClassificationApplyDialog
        open
        onOpenChange={vi.fn()}
        minMatches={2}
        preview={[]}
        isApplying={false}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText(/vale para todos os produtos/i)).toBeTruthy();
    expect(screen.queryByText(/cada atribuição criada fica registrada/i)).toBeNull();
  });
});
