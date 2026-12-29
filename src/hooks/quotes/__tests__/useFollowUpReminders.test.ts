/**
 * Contrato de leitura de `public.follow_up_reminders`: mapeamento das colunas,
 * classificação atrasado/a fazer/concluído e rótulos de motivo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbInvokeMock = vi.fn();

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: (...args: unknown[]) => dbInvokeMock(...args),
  dbInvokeDelete: vi.fn(),
  dbInvokeSingle: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
  useMutation: (opts: unknown) => opts,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import {
  isOverdue,
  mapReminder,
  reminderTypeLabel,
  summarize,
  useFollowUpReminders,
  type FollowUpReminder,
} from '../useFollowUpReminders';

beforeEach(() => {
  dbInvokeMock.mockReset();
});

const ROW = {
  id: 'r1',
  quote_id: 'q1',
  reminder_type: 'no_view',
  scheduled_for: '2026-06-20T09:00:10.013Z',
  is_completed: false,
  completed_at: null,
  title: 'Orcamento 1234 sem visualizacao',
  notes: 'Cliente ACME ainda nao abriu o link.',
  created_at: '2026-06-20T09:00:10.013Z',
};

describe('mapReminder', () => {
  it('mapeia as colunas da tabela para o modelo da tela', () => {
    const r = mapReminder(ROW);
    expect(r).toMatchObject({
      id: 'r1',
      quoteId: 'q1',
      reminderType: 'no_view',
      isCompleted: false,
      title: 'Orcamento 1234 sem visualizacao',
    });
  });

  it('usa título padrão quando a coluna vem vazia', () => {
    expect(mapReminder({ ...ROW, title: '   ' }).title).toBe('Follow-up de orçamento');
    expect(mapReminder({ ...ROW, title: null }).title).toBe('Follow-up de orçamento');
  });

  it('trata is_completed nulo como pendente', () => {
    expect(mapReminder({ ...ROW, is_completed: null }).isCompleted).toBe(false);
  });
});

describe('isOverdue', () => {
  const now = new Date('2026-06-25T12:00:00.000Z');

  it('é atrasado quando pendente e a data já passou', () => {
    expect(isOverdue(mapReminder(ROW), now)).toBe(true);
  });

  it('não é atrasado quando a data é futura', () => {
    const futuro = mapReminder({ ...ROW, scheduled_for: '2026-07-01T09:00:00.000Z' });
    expect(isOverdue(futuro, now)).toBe(false);
  });

  it('concluído nunca é atrasado', () => {
    const feito = mapReminder({ ...ROW, is_completed: true });
    expect(isOverdue(feito, now)).toBe(false);
  });

  it('sem data não é atrasado', () => {
    expect(isOverdue(mapReminder({ ...ROW, scheduled_for: null }), now)).toBe(false);
  });
});

describe('summarize', () => {
  it('separa atrasados, a fazer e concluídos', () => {
    const now = new Date('2026-06-25T12:00:00.000Z');
    const lista: FollowUpReminder[] = [
      mapReminder(ROW),
      mapReminder({ ...ROW, id: 'r2', scheduled_for: '2026-07-10T09:00:00.000Z' }),
      mapReminder({ ...ROW, id: 'r3', is_completed: true, completed_at: '2026-06-21T10:00:00Z' }),
    ];
    expect(summarize(lista, now)).toEqual({ atrasados: 1, aFazer: 1, concluidos: 1 });
  });
});

describe('reminderTypeLabel', () => {
  it('traduz os tipos gravados pelo cron', () => {
    expect(reminderTypeLabel('no_view')).toBe('Cliente não abriu');
    expect(reminderTypeLabel('no_response')).toBe('Visto, sem resposta');
    expect(reminderTypeLabel('expiring')).toBe('Orçamento vencendo');
    expect(reminderTypeLabel('manual')).toBe('Criado por você');
  });

  it('devolve o próprio valor para tipo desconhecido', () => {
    expect(reminderTypeLabel('outro')).toBe('outro');
  });
});

describe('useFollowUpReminders', () => {
  it('lê a tabela ordenada pela data agendada e mapeia as linhas', async () => {
    dbInvokeMock.mockResolvedValue({ records: [ROW], count: 1 });
    const opts = useFollowUpReminders() as unknown as {
      queryFn: () => Promise<FollowUpReminder[]>;
    };
    const out = await opts.queryFn();

    expect(dbInvokeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        table: 'follow_up_reminders',
        operation: 'select',
        orderBy: { column: 'scheduled_for', ascending: true },
      }),
    );
    expect(out).toHaveLength(1);
    expect(out[0].quoteId).toBe('q1');
  });

  it('devolve lista vazia quando a RLS não libera nenhuma linha', async () => {
    dbInvokeMock.mockResolvedValue({ records: [], count: 0 });
    const opts = useFollowUpReminders() as unknown as {
      queryFn: () => Promise<FollowUpReminder[]>;
    };
    expect(await opts.queryFn()).toEqual([]);
  });
});
