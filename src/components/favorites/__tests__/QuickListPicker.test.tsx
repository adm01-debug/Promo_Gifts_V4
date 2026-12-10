import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickListPicker } from '@/components/favorites/QuickListPicker';
import type { FavoriteList } from '@/hooks/favorites/useFavoriteLists';

const list = (over: Partial<FavoriteList>): FavoriteList => ({
  id: 'l1',
  user_id: 'u1',
  name: 'Lista',
  description: null,
  color: '#000000',
  icon: 'heart',
  is_default: false,
  is_archived: false,
  ...over,
});

const baseProps = {
  open: true,
  onOpenChange: () => {},
  lists: [list({ id: 'a', name: 'Natal 2026' }), list({ id: 'b', name: 'Brindes padrão', is_default: true })],
  existingListIds: new Set<string>(),
  onPick: () => {},
  onCreateAndPick: () => Promise.resolve('novo'),
};

describe('QuickListPicker — seletor de lista ao favoritar', () => {
  it('lista as listas do vendedor e salva o produto na escolhida', () => {
    const onPick = vi.fn();
    render(
      <QuickListPicker {...baseProps} onPick={onPick} productName="Caneca térmica">
        <span>trigger</span>
      </QuickListPicker>,
    );
    expect(screen.getByText('Salvar em qual lista?')).toBeTruthy();
    expect(screen.getByText('Caneca térmica')).toBeTruthy();
    fireEvent.click(screen.getByText('Natal 2026'));
    expect(onPick).toHaveBeenCalledWith('a');
  });

  it('cria lista nova inline e salva o produto nela', async () => {
    const onPick = vi.fn();
    const onCreateAndPick = vi.fn(() => Promise.resolve('nova-lista'));
    render(
      <QuickListPicker {...baseProps} onPick={onPick} onCreateAndPick={onCreateAndPick}>
        <span>trigger</span>
      </QuickListPicker>,
    );
    fireEvent.click(screen.getByText('Nova lista…'));
    fireEvent.change(screen.getByPlaceholderText('Nome da nova lista'), {
      target: { value: 'Feira de dezembro' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await vi.waitFor(() => expect(onCreateAndPick).toHaveBeenCalledWith('Feira de dezembro'));
    expect(onPick).toHaveBeenCalledWith('nova-lista');
  });
});