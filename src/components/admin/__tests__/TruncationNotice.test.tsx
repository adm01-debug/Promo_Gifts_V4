import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TruncationNotice } from '../TruncationNotice';

describe('TruncationNotice', () => {
  it('não aparece abaixo do teto', () => {
    render(<TruncationNotice shown={499} limit={500} />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('avisa quantos estão na tela quando a consulta bate no teto', () => {
    render(<TruncationNotice shown={1000} limit={1000} />);

    expect(screen.getByRole('status')).toHaveTextContent('Mostrando os 1.000 mais recentes');
  });
});
