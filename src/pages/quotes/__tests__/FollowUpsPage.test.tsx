/**
 * Testes — FollowUpsPage (/orcamentos/follow-ups).
 * Prova que a tela monta os KPIs, separa as abas, mostra o estado vazio e
 * dispara concluir/reabrir/excluir contra o hook.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import FollowUpsPage from '@/pages/quotes/FollowUpsPage';
import type * as FollowUpModuleNS from '@/hooks/quotes/useFollowUpReminders';
import {
  isOverdue,
  mapReminder,
  reminderTypeLabel,
  summarize,
} from '@/hooks/quotes/useFollowUpReminders';

type FollowUpModule = typeof FollowUpModuleNS;

const setCompletedMutate = vi.fn();
const removeMutate = vi.fn();
const useFollowUpRemindersMock = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/quotes/NewFollowUpDialog', () => ({
  NewFollowUpDialog: () => <div role="dialog">formulário de lembrete</div>,
}));

vi.mock('@/hooks/quotes/useFollowUpReminders', async () => {
  const real = await vi.importActual<FollowUpModule>('@/hooks/quotes/useFollowUpReminders');
  return {
    ...real,
    useFollowUpReminders: () => useFollowUpRemindersMock(),
    useFollowUpReminderMutations: () => ({
      setCompleted: { mutate: setCompletedMutate, isPending: false },
      remove: { mutate: removeMutate, isPending: false },
    }),
  };
});

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

const ROW = {
  id: 'r1',
  quote_id: 'q1',
  reminder_type: 'no_view',
  scheduled_for: '2026-06-20T09:00:10.013Z',
  is_completed: false,
  completed_at: null,
  title: 'Orcamento 1234 sem retorno',
  notes: 'Cliente ACME ainda nao respondeu.',
  created_at: '2026-06-20T09:00:10.013Z',
};

function setup(records: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}) {
  useFollowUpRemindersMock.mockReturnValue({
    data: records.map((r) => mapReminder(r as never)),
    isLoading: false,
    error: null,
    isFetching: false,
    ...extra,
  });
  return render(
    <MemoryRouter>
      <FollowUpsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  setCompletedMutate.mockReset();
  removeMutate.mockReset();
  useFollowUpRemindersMock.mockReset();
});

describe('FollowUpsPage', () => {
  it('mostra o lembrete atrasado com motivo e link para o orçamento', () => {
    setup([ROW]);
    expect(screen.getByTestId('page-title-follow-ups')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-atrasados')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-a-fazer')).toHaveTextContent('0');
    expect(screen.getByText('Enviado, sem resposta')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /abrir orçamento/i })).toHaveAttribute(
      'href',
      '/orcamentos/q1',
    );
  });

  it('conclui o follow-up pelo botão', async () => {
    setup([ROW]);
    await userEvent.click(screen.getByRole('button', { name: /concluir/i }));
    expect(setCompletedMutate).toHaveBeenCalledWith({ id: 'r1', completed: true });
  });

  it('exclui o follow-up pelo botão', async () => {
    setup([ROW]);
    await userEvent.click(screen.getByRole('button', { name: /excluir follow-up/i }));
    expect(removeMutate).toHaveBeenCalledWith('r1');
  });

  it('o concluído sai dos atrasados e permite reabrir na aba Concluídos', async () => {
    setup([{ ...ROW, is_completed: true, completed_at: '2026-06-21T10:00:00.000Z' }]);
    expect(screen.getByTestId('kpi-concluidos')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-atrasados')).toHaveTextContent('0');
    expect(screen.queryByTestId('follow-up-card')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /concluídos/i }));
    await userEvent.click(screen.getByRole('button', { name: /reabrir/i }));
    expect(setCompletedMutate).toHaveBeenCalledWith({ id: 'r1', completed: false });
  });

  it('abre o formulário de novo lembrete', async () => {
    setup([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /novo lembrete/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há nada pendente', () => {
    setup([]);
    expect(screen.getByText(/estão em dia/i)).toBeInTheDocument();
  });

  it('mostra erro de leitura sem quebrar a tela', () => {
    useFollowUpRemindersMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('permission denied'),
      isFetching: false,
    });
    render(
      <MemoryRouter>
        <FollowUpsPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/não foi possível carregar/i)).toBeInTheDocument();
  });
});

describe('helpers reexportados na tela', () => {
  it('classificação usada pelas abas bate com o resumo', () => {
    const now = new Date('2026-06-25T12:00:00.000Z');
    const lista = [mapReminder(ROW as never)];
    expect(isOverdue(lista[0], now)).toBe(true);
    expect(summarize(lista, now).atrasados).toBe(1);
    expect(reminderTypeLabel(lista[0].reminderType)).toBe('Enviado, sem resposta');
  });
});
