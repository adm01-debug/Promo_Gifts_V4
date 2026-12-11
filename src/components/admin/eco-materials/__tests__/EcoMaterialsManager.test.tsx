import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { EcoMaterialsManager } from '@/components/admin/eco-materials/EcoMaterialsManager';

const h = vi.hoisted(() => ({
  materials: vi.fn(),
  setEco: vi.fn(),
  notes: vi.fn(),
  backfill: vi.fn(),
  auth: vi.fn(),
}));

vi.mock('@/hooks/admin/useEcoMaterialConfig', () => ({
  useEcoMaterials: () => h.materials(),
  useSetEcoMaterial: () => ({ mutateAsync: h.setEco, isPending: false }),
  useUpdateEcoMaterialNotes: () => ({ mutateAsync: h.notes, isPending: false }),
  useBackfillEcoLinks: () => ({ mutateAsync: h.backfill, isPending: false }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => h.auth() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const ROWS = [
  { materialId: 'm1', name: 'Bambu', isEco: true, hasConfig: true, notes: null },
  { materialId: 'm2', name: 'Plástico', isEco: false, hasConfig: false, notes: null },
];

describe('EcoMaterialsManager', () => {
  beforeEach(() => {
    h.setEco.mockReset().mockResolvedValue(undefined);
    h.notes.mockReset().mockResolvedValue(undefined);
    h.backfill.mockReset();
    h.auth.mockReturnValue({ isAdmin: true });
    h.materials.mockReturnValue({ data: ROWS, isLoading: false, isError: false, refetch: vi.fn() });
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
  });

  it('mostra skeleton enquanto carrega', () => {
    h.materials.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    });
    render(<EcoMaterialsManager />);
    expect(screen.getByTestId('eco-materials-loading')).toBeInTheDocument();
  });

  it('mostra erro com opcao de tentar de novo', async () => {
    const refetch = vi.fn();
    h.materials.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    render(<EcoMaterialsManager />);
    expect(screen.getByTestId('eco-materials-error')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByText('Tentar de novo'));
    expect(refetch).toHaveBeenCalled();
  });

  it('mostra o vazio quando nao ha materiais', () => {
    h.materials.mockReturnValue({ data: [], isLoading: false, isError: false, refetch: vi.fn() });
    render(<EcoMaterialsManager />);
    expect(screen.getByTestId('eco-materials-empty')).toBeInTheDocument();
  });

  it('lista os materiais e marca os ecologicos', () => {
    render(<EcoMaterialsManager />);
    expect(screen.getAllByTestId('eco-material-row')).toHaveLength(2);
    expect(screen.getByText('1 de 2 materiais marcados', { exact: false })).toBeInTheDocument();
    expect(screen.getAllByTestId('eco-switch')[0]).toBeChecked();
    expect(screen.getAllByTestId('eco-switch')[1]).not.toBeChecked();
  });

  it('liga um material pelo switch', async () => {
    const user = userEvent.setup();
    render(<EcoMaterialsManager />);
    await user.click(screen.getAllByTestId('eco-switch')[1]);
    await waitFor(() =>
      expect(h.setEco).toHaveBeenCalledWith({
        materialId: 'm2',
        materialName: 'Plástico',
        isEco: true,
      }),
    );
  });

  it('avisa quando a escrita falha', async () => {
    h.setEco.mockRejectedValue(new Error('rls'));
    const user = userEvent.setup();
    render(<EcoMaterialsManager />);
    await user.click(screen.getAllByTestId('eco-switch')[0]);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Não foi possível atualizar o material',
        expect.any(Object),
      ),
    );
  });

  it('reaplica os vinculos e mostra o retorno', async () => {
    h.backfill.mockResolvedValue({
      produtosProcessados: 120,
      linksCategoriaCriados: 3,
      linksDataCriados: 4,
    });
    const user = userEvent.setup();
    render(<EcoMaterialsManager />);
    await user.click(screen.getByTestId('eco-backfill'));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Vínculos reaplicados',
        expect.objectContaining({ description: expect.stringContaining('120 produtos') }),
      ),
    );
  });

  it('desabilita a edicao e o reaplicar para quem nao e admin', () => {
    h.auth.mockReturnValue({ isAdmin: false });
    render(<EcoMaterialsManager />);
    expect(screen.getByTestId('eco-backfill')).toBeDisabled();
    expect(screen.getAllByTestId('eco-switch')[0]).toBeDisabled();
    expect(
      screen.getByText('Somente administradores podem alterar esta lista.'),
    ).toBeInTheDocument();
  });
});
