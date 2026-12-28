import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QuoteSendToClientButton } from '../QuoteSendToClientButton';

describe('QuoteSendToClientButton — envio desligado até o banco registrar o envio', () => {
  it.each(['pending', 'sent', 'viewed'] as const)('mostra o botão desligado em %s', (status) => {
    render(<QuoteSendToClientButton status={status} />);
    expect(screen.getByRole('button', { name: 'Envio em preparação' })).toBeDisabled();
  });

  it('não aparece em rascunho', () => {
    const { container } = render(<QuoteSendToClientButton status="draft" />);
    expect(container).toBeEmptyDOMElement();
  });
});
