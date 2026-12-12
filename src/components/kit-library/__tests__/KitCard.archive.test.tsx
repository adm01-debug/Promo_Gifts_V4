/**
 * L420: o filtro "Arquivados" da biblioteca vinha sempre vazio porque nenhuma
 * ação gravava `status = 'archived'`. O card precisa oferecer arquivar/reativar.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { KitCard, type KitCardData } from '../KitCard';

const base: KitCardData = {
  id: 'k1',
  name: 'Kit Promocional',
  color: '#3B82F6',
  icon: 'Package',
  totalPrice: 120,
  itemsCount: 3,
};

describe('KitCard — arquivar (L420)', () => {
  it('oferece "Arquivar kit" quando o kit está ativo', () => {
    render(<KitCard variant="mine" data={base} onToggleArchive={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Arquivar kit' })).toBeInTheDocument();
  });

  it('oferece "Reativar kit" quando o kit está arquivado', () => {
    render(<KitCard variant="mine" data={{ ...base, status: 'archived' }} onToggleArchive={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Reativar kit' })).toBeInTheDocument();
  });

  it('chama o handler ao clicar', async () => {
    const onToggleArchive = vi.fn();
    render(<KitCard variant="mine" data={base} onToggleArchive={onToggleArchive} />);

    await userEvent.click(screen.getByRole('button', { name: 'Arquivar kit' }));

    expect(onToggleArchive).toHaveBeenCalledTimes(1);
  });

  it('não mostra a ação em templates', () => {
    render(<KitCard variant="template" data={base} onToggleArchive={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Arquivar kit|Reativar kit/ })).toBeNull();
  });
});
