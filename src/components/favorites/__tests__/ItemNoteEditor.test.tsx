import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ItemNoteEditor } from '../ItemNoteEditor';

const openEditor = (initialNote: string | null, onSave = vi.fn()) => {
  render(<ItemNoteEditor initialNote={initialNote} onSave={onSave} />);
  fireEvent.click(screen.getByRole('button', { name: /nota/i }));
  return onSave;
};

describe('ItemNoteEditor', () => {
  it('grava a nota sem espaços nas pontas', async () => {
    const onSave = openEditor(null);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  azul  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('azul'));
  });

  it('nota em branco apaga a anotação (null)', async () => {
    const onSave = openEditor('antiga');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null));
  });
});
