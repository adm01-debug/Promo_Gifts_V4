import { useState, type ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SourcedItemError } from '@/lib/sourced-item/messages';
import { mergeSettings } from '@/lib/sourced-item/settings';
import { SourcedItemRulesCard } from '../SourcedItemRulesCard';
import { SourcedItemSellersCard } from '../SourcedItemSellersCard';
import { SourcedItemSwitchCard } from '../SourcedItemSwitchCard';

const h = vi.hoisted(() => ({
  settings: vi.fn(),
  saveSettings: vi.fn(),
  sellers: vi.fn(),
  setSeller: vi.fn(),
  mode: vi.fn(),
  saveMode: vi.fn(),
  refreshAAL: vi.fn(),
  verify: vi.fn(),
}));

vi.mock('@/lib/sourced-item/admin', () => ({
  fetchSourcedSettings: h.settings,
  saveSourcedSettings: h.saveSettings,
  fetchCostSellers: h.sellers,
  setCostSeller: h.setSeller,
  saveManualItemMode: h.saveMode,
}));
vi.mock('@/lib/sourced-item/api', () => ({ fetchManualItemMode: h.mode }));
vi.mock('@/lib/crm-db', () => ({ invokeCrmDb: vi.fn() }));
vi.mock('@/lib/auth/verifyTotp', () => ({ verifyTotp: h.verify }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'adm' }, refreshAAL: h.refreshAAL }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function Wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Números inventados, só para o teste.
const settings = {
  cost_entry: 'liberados' as const,
  photo_above: 111,
  min_similar: 4,
  cost_valid_days: 22,
  confirm_tolerance_percent: 3,
  floor_discount_percent: 2,
  purchase_hours: 5,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.settings.mockResolvedValue(settings);
  h.sellers.mockResolvedValue([{ userId: 'v1', name: 'Vendedora Um', allowed: true }]);
  h.mode.mockResolvedValue('livre');
  h.verify.mockResolvedValue(null);
  h.setSeller.mockResolvedValue(undefined);
  h.saveSettings.mockResolvedValue(undefined);
});

describe('administração do item fora do catálogo', () => {
  it('tirar a liberação grava desligado, sem apagar', async () => {
    render(<SourcedItemSellersCard />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole('switch', { name: 'Liberar Vendedora Um' }));
    await waitFor(() => expect(h.setSeller).toHaveBeenCalledWith('v1', false, 'adm'));
  });

  it('pede o segundo fator e repete a gravação', async () => {
    h.setSeller.mockRejectedValueOnce(new SourcedItemError('x', 'segundo_fator'));
    render(<SourcedItemSellersCard />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole('switch', { name: 'Liberar Vendedora Um' }));
    fireEvent.change(await screen.findByLabelText(/Código de 6 dígitos/), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e gravar' }));
    await waitFor(() => expect(h.setSeller).toHaveBeenCalledTimes(2));
    expect(h.refreshAAL).toHaveBeenCalled();
  });

  it('grava as regras com o que foi mudado', async () => {
    render(<SourcedItemRulesCard />, { wrapper: Wrapper });
    fireEvent.change(await screen.findByLabelText('Validade da cotação (dias)'), {
      target: { value: '33' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gravar regras' }));
    await waitFor(() =>
      expect(h.saveSettings).toHaveBeenCalledWith({ ...settings, cost_valid_days: 33 }, 'adm'),
    );
  });

  it('não aceita valor fora do limite do banco', () => {
    expect(mergeSettings(settings, { min_similar: '31' })).toBeNull();
    expect(mergeSettings(settings, { cost_valid_days: '1,5' })).toBeNull();
    expect(mergeSettings(settings, { purchase_hours: '' })).toBeNull();
    expect(mergeSettings(settings, { photo_above: '12,5' })?.photo_above).toBe(12.5);
  });

  it.each([
    ['regras', SourcedItemRulesCard],
    ['vendedores', SourcedItemSellersCard],
    ['chave', SourcedItemSwitchCard],
  ])('banco sem a atualização: %s avisa e não quebra', async (_label, Card) => {
    h.settings.mockResolvedValue(null);
    h.sellers.mockResolvedValue(null);
    h.mode.mockResolvedValue(null);
    render(<Card />, { wrapper: Wrapper });
    expect(await screen.findByText(/Ainda não disponível/)).toBeInTheDocument();
  });

  it('falha de leitura oferece tentar de novo', async () => {
    h.settings.mockRejectedValue(new Error('x'));
    render(<SourcedItemRulesCard />, { wrapper: Wrapper });
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
