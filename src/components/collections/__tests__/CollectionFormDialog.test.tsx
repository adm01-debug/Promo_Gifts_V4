import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CollectionFormDialog } from '../CollectionFormDialog';

vi.mock('@/components/favorites/FavoritesClientPicker', () => ({
  FavoritesClientPicker: () => null,
}));

const renderDialog = (name: string) => {
  const onSubmit = vi.fn();
  render(
    <CollectionFormDialog
      open
      isEditing={false}
      formData={{ name, description: '', color: '#000000', icon: '⭐' }}
      onFormChange={vi.fn()}
      onSubmit={onSubmit}
      onClose={vi.fn()}
      defaultColors={['#000000']}
      defaultIcons={['⭐']}
    />,
  );
  return onSubmit;
};

describe('CollectionFormDialog', () => {
  it('sem nome não cria, nem pelo Enter', () => {
    const onSubmit = renderDialog('   ');

    expect(screen.getByRole('button', { name: 'Criar' })).toBeDisabled();
    fireEvent.keyDown(screen.getByPlaceholderText('Ex: Clientes Premium'), { key: 'Enter' });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('com nome, o Enter cria', () => {
    const onSubmit = renderDialog('Premium');

    fireEvent.keyDown(screen.getByPlaceholderText('Ex: Clientes Premium'), { key: 'Enter' });

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
