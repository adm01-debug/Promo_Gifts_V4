import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchKitDiscountSettings,
  saveKitDiscountTiers,
} from '@/lib/kit-builder/quantity-discount-api';
import KitQuantityDiscountsPage from '../KitQuantityDiscountsPage';

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'admin-1' }, isSupervisorOrAbove: true }),
}));
vi.mock('@/lib/kit-builder/quantity-discount-api', () => ({
  fetchKitDiscountSettings: vi.fn(),
  fetchKitDiscountCap: vi.fn(),
  saveKitDiscountTiers: vi.fn(() => Promise.resolve()),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const saved = {
  id: 't1',
  kit_type: null,
  min_quantity: 100,
  percent: 5,
  active: true,
  valid_from: null,
  valid_until: null,
};

function renderPage() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <KitQuantityDiscountsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function fillNewTier(min: string, percent: string) {
  fireEvent.click(screen.getByRole('button', { name: /Nova faixa/ }));
  fireEvent.change(screen.getByLabelText('A partir de (kits)'), { target: { value: min } });
  fireEvent.change(screen.getByLabelText('Desconto (%)'), { target: { value: percent } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar faixa' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchKitDiscountSettings).mockResolvedValue({
    tiers: [saved],
    updatedAt: '2026-12-27T10:00:00Z',
  });
});

describe('KitQuantityDiscountsPage', () => {
  it('recusa faixa sobreposta sem gravar', async () => {
    renderPage();
    await screen.findByRole('table', { name: 'Faixas de desconto' });
    fillNewTier('100', '7');
    expect(screen.getByRole('alert')).toHaveTextContent('Já existe uma faixa ativa');
    expect(saveKitDiscountTiers).not.toHaveBeenCalled();
  });

  it('cria a faixa preservando as demais', async () => {
    renderPage();
    await screen.findByRole('table', { name: 'Faixas de desconto' });
    fillNewTier('500', '7,5');
    await waitFor(() => expect(saveKitDiscountTiers).toHaveBeenCalled());
    const [tiers, readAt, userId] = vi.mocked(saveKitDiscountTiers).mock.calls[0] ?? [];
    expect(tiers).toEqual([saved, expect.objectContaining({ min_quantity: 500, percent: 7.5 })]);
    expect(readAt).toBe('2026-12-27T10:00:00Z');
    expect(userId).toBe('admin-1');
  });

  it('diz que não há desconto quando nada está cadastrado', async () => {
    vi.mocked(fetchKitDiscountSettings).mockResolvedValue({ tiers: [], updatedAt: null });
    renderPage();
    expect(await screen.findByText(/nenhum kit recebe desconto/)).toBeInTheDocument();
  });
});
