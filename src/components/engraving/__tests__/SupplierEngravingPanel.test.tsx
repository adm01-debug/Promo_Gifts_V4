import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupplyRule } from '@/lib/engraving-supply/types';
import { SupplierEngravingPanel } from '../SupplierEngravingPanel';

const h = vi.hoisted(() => ({
  isAdmin: true,
  rules: null as SupplyRule[] | null,
  enabled: true,
  mutate: vi.fn(),
  saveSettings: vi.fn(),
}));

const loaded = <T,>(data: T) => ({ data, isLoading: false, isError: false, refetch: vi.fn() });

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: h.isAdmin }) }));
vi.mock('../SupplierEngravingPreview', () => ({ SupplierEngravingPreview: () => null }));
vi.mock('@/hooks/gravacao/useSupplierEngravingRules', () => ({
  useSupplierEngravingRules: () => ({
    rules: loaded(h.rules),
    suppliers: loaded([{ id: 's1', name: 'Só Marcas' }]),
    groups: loaded([]),
    productNames: loaded(new Map()),
    save: { mutate: h.mutate, isPending: false },
    settings: loaded({ enabled: h.enabled, extra_multiplier: null }),
    saveSettings: { mutate: h.saveSettings, isPending: false },
  }),
}));

const rule = (patch: Partial<SupplyRule> = {}): SupplyRule => ({
  id: 'r1',
  supplier_id: 's1',
  product_id: null,
  product_group_id: null,
  technique_group: null,
  mode: 'inclusa',
  included_text: 'Laser em 1 lado',
  price_source: 'fornecedor',
  price_percent: null,
  min_quantity: null,
  max_engravings: 1,
  supplier_lead_days: null,
  max_colors: null,
  max_width_cm: null,
  max_height_cm: null,
  valid_from: '2026-12-01',
  valid_until: null,
  is_active: true,
  note: null,
  ...patch,
});

beforeEach(() => {
  h.isAdmin = true;
  h.rules = [rule()];
  h.enabled = true;
  h.mutate.mockClear();
  h.saveSettings.mockClear();
});

describe('aba Gravação do fornecedor', () => {
  it('sem a tabela no banco, avisa que ainda não está disponível', () => {
    h.rules = null;
    render(<SupplierEngravingPanel />);
    expect(screen.getByText(/ainda não disponível/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova regra' })).toBeNull();
  });

  it('quem não administra não vê as regras nem a chave', () => {
    h.isAdmin = false;
    render(<SupplierEngravingPanel />);
    expect(screen.getByText(/Só administrador vê e altera/)).toBeInTheDocument();
    expect(screen.queryByText('Laser em 1 lado')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('com a chave desligada, avisa do site novo e não liga regra', () => {
    h.enabled = false;
    h.rules = [rule({ is_active: false })];
    render(<SupplierEngravingPanel />);
    expect(screen.getByText('Ligue só depois que o site novo estiver no ar.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: /Regra ligada/ }));
    expect(h.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('switch', { name: 'Gravação do fornecedor ligada' }));
    expect(h.saveSettings).toHaveBeenCalledWith({ enabled: true });
  });

  it('desligar grava só a situação', () => {
    render(<SupplierEngravingPanel />);
    fireEvent.click(screen.getByRole('switch', { name: /Regra ligada/ }));
    expect(h.mutate).toHaveBeenCalledWith({ input: { is_active: false }, id: 'r1' });
  });

  it('avisa o conflito antes de salvar', () => {
    render(<SupplierEngravingPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Nova regra' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Fornecedor'), { target: { value: 's1' } });
    fireEvent.change(within(dialog).getByLabelText(/O que vem gravado/), {
      target: { value: 'Silk' },
    });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Já existe uma regra ativa');
    expect(within(dialog).getByRole('button', { name: 'Salvar regra' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Técnica'), { target: { value: 'LASER' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar regra' }));
    expect(h.mutate).toHaveBeenCalledWith(
      { input: expect.objectContaining({ technique_group: 'LASER' }), id: null },
      expect.anything(),
    );
  });
});
