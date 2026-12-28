import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientCatalogButton } from '../ClientCatalogButton';

const navigate = vi.fn();
const signals = { colorGroupIds: ['g1'] as string[], ramoPaiId: 'r1' as string | null };

vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('@/hooks/assistant/useClientBrandSignals', () => ({
  useClientBrandSignals: () => ({ sinais: signals, isLoading: false, isError: false }),
}));
vi.mock('@/hooks/crm/useRamoAtividade', () => ({
  useRamosAtividade: () => ({ data: [{ id: 'r1', slug: 'saude' }] }),
}));
vi.mock('@/hooks/products/useColorSystem', () => ({
  useColorSystem: () => ({ data: { groups: [{ id: 'g1', slug: 'azul' }] } }),
}));

describe('ClientCatalogButton', () => {
  beforeEach(() => {
    navigate.mockClear();
    signals.colorGroupIds = ['g1'];
    signals.ramoPaiId = 'r1';
  });

  it('abre o catálogo com as cores e o ramo do cliente', () => {
    render(<ClientCatalogButton clientId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: /catálogo para este cliente/i }));

    expect(navigate).toHaveBeenCalledWith('/filtros?colorGroups=azul&ramosAtividade=saude');
  });

  it('sem cor nem ramo fica desligado e explica', () => {
    signals.colorGroupIds = [];
    signals.ramoPaiId = null;
    render(<ClientCatalogButton clientId="c1" />);

    expect(screen.getByRole('button')).toHaveProperty('disabled', true);
    expect(screen.getByText(/cadastre a cor da marca/i)).toBeTruthy();
  });
});
