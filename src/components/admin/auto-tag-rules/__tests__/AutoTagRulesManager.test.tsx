import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  rules: { isLoading: false, isError: false, data: undefined as unknown },
  toggleCalls: [] as unknown[],
  reapplyRun: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/hooks/admin/useAutoTagRules', () => ({
  useAutoTagRules: () => ({ ...mocks.rules, refetch: vi.fn() }),
  useActiveTagOptions: () => ({ data: [{ slug: 'premium', name: 'Premium' }] }),
  useSaveAutoTagRule: () => ({ mutate: vi.fn(), isPending: false }),
  useToggleAutoTagRule: () => ({ mutate: (v: unknown) => mocks.toggleCalls.push(v) }),
}));

vi.mock('@/hooks/admin/useReapplyTags', () => ({
  useReapplyTags: () => ({
    run: mocks.reapplyRun,
    progress: null,
    isRunning: false,
    error: null,
  }),
}));

const { AutoTagRulesManager } = await import('../AutoTagRulesManager');

const RULES = [
  {
    id: 'r1',
    rule_name: 'Premium por preço',
    rule_type: 'price',
    condition_field: 'base_price',
    condition_operator: 'greater_than',
    condition_value: '100',
    condition_value_max: null,
    tag_slug: 'premium',
    priority: 10,
    is_active: true,
  },
  {
    id: 'r2',
    rule_name: 'Legada',
    rule_type: 'name_match',
    condition_field: 'product_name',
    condition_operator: 'contains',
    condition_value: 'x',
    condition_value_max: null,
    tag_slug: 'premium',
    priority: 20,
    is_active: true,
  },
];

beforeEach(() => {
  mocks.rules = { isLoading: false, isError: false, data: RULES };
  mocks.toggleCalls.length = 0;
  mocks.reapplyRun.mockReset();
});

describe('AutoTagRulesManager', () => {
  it('mostra skeleton enquanto carrega', () => {
    mocks.rules = { isLoading: true, isError: false, data: undefined };
    render(<AutoTagRulesManager />);
    expect(screen.getByTestId('auto-tag-rules-loading')).toBeTruthy();
  });

  it('mostra estado de erro com retry', () => {
    mocks.rules = { isLoading: false, isError: true, data: undefined };
    render(<AutoTagRulesManager />);
    expect(screen.getByTestId('auto-tag-rules-error')).toBeTruthy();
  });

  it('mostra estado vazio sem regras', () => {
    mocks.rules = { isLoading: false, isError: false, data: [] };
    render(<AutoTagRulesManager />);
    expect(screen.getByTestId('auto-tag-rules-empty')).toBeTruthy();
  });

  it('lista regras e marca como não avaliada a que o motor ignora', () => {
    render(<AutoTagRulesManager />);
    expect(screen.getAllByTestId('auto-tag-rule-row')).toHaveLength(2);
    expect(screen.getByText(/name_match: motor não avalia/)).toBeTruthy();
    expect(screen.queryByLabelText('Editar regra Legada')).toBeNull();
    expect(screen.getByLabelText('Editar regra Premium por preço')).toBeTruthy();
  });

  it('desativa a regra pelo interruptor (sem apagar)', async () => {
    render(<AutoTagRulesManager />);
    await userEvent.click(screen.getByLabelText('Ativar regra Premium por preço'));
    expect(mocks.toggleCalls).toEqual([{ id: 'r1', isActive: false }]);
  });

  it('só reaplica depois de confirmar', async () => {
    render(<AutoTagRulesManager />);
    await userEvent.click(screen.getByTestId('reapply-tags-button'));
    expect(mocks.reapplyRun).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Reaplicar' }));
    expect(mocks.reapplyRun).toHaveBeenCalledTimes(1);
  });
});
