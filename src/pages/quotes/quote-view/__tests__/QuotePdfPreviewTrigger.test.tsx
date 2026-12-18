import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { QuotePdfPreviewTrigger } from '../QuotePdfPreviewTrigger';

describe('QuotePdfPreviewTrigger', () => {
  it('abre o diálogo quando usado como trigger asChild (mesmo uso do PdfGenerationDialog)', async () => {
    render(
      <Dialog>
        <DialogTrigger asChild>
          <QuotePdfPreviewTrigger />
        </DialogTrigger>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Preview da proposta</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const botao = screen.getByTestId('pdf-preview-trigger');
    expect(botao).toHaveAttribute('aria-haspopup', 'dialog');
    await userEvent.click(botao);
    expect(await screen.findByText('Preview da proposta')).toBeInTheDocument();
  });
});
