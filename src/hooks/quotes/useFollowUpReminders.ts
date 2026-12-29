/**
 * Lembretes de follow-up do vendedor, lidos de `public.follow_up_reminders`.
 *
 * O cron `quote-followup-reminders` (job 258, diário às 09:17) grava um lembrete
 * por orçamento enviado há 2+ dias que o cliente não abriu (`no_view`) ou abriu e
 * não respondeu (`no_response`). A tabela já tinha 154 lembretes e nenhuma tela,
 * hook ou edge function lia — o vendedor nunca viu nada disso.
 *
 * A policy `Users can manage own reminders` é FOR ALL para `authenticated` com
 * `seller_id = auth.uid()`, então ler, concluir, reabrir, criar e excluir é só
 * de front: não precisa de grant nem de RPC.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { dbInvoke, dbInvokeDelete, dbInvokeSingle } from '@/lib/db/postgrest';

const SELECT =
  'id, quote_id, seller_id, reminder_type, scheduled_for, is_sent, sent_at, is_completed, completed_at, title, notes, created_at';

export const FOLLOW_UP_QUERY_KEY = ['follow-up-reminders'] as const;

/** Tipos gravados pelo cron (`no_view`, `no_response`, `expiring`) ou `manual`. */
export type ReminderType = string;

export interface FollowUpReminder {
  id: string;
  quoteId: string | null;
  reminderType: ReminderType;
  scheduledFor: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  title: string;
  notes: string | null;
  createdAt: string | null;
}

interface FollowUpRow {
  id: string;
  quote_id: string | null;
  reminder_type: string | null;
  scheduled_for: string | null;
  is_completed: boolean | null;
  completed_at: string | null;
  title: string | null;
  notes: string | null;
  created_at: string | null;
}

export function mapReminder(row: FollowUpRow): FollowUpReminder {
  return {
    id: row.id,
    quoteId: row.quote_id,
    reminderType: row.reminder_type ?? 'expiring',
    scheduledFor: row.scheduled_for,
    isCompleted: row.is_completed === true,
    completedAt: row.completed_at,
    title: row.title?.trim() || 'Follow-up de orçamento',
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/** Atrasado = pendente e com data de agendamento já no passado. */
export function isOverdue(reminder: FollowUpReminder, now: Date = new Date()): boolean {
  if (reminder.isCompleted || !reminder.scheduledFor) return false;
  const when = new Date(reminder.scheduledFor).getTime();
  return Number.isFinite(when) && when < now.getTime();
}

/** Rótulo de negócio para o motivo do lembrete. */
export function reminderTypeLabel(type: ReminderType): string {
  switch (type) {
    case 'no_view':
      return 'Cliente não abriu';
    case 'no_response':
      return 'Visto, sem resposta';
    case 'expiring':
      return 'Orçamento vencendo';
    case 'manual':
      return 'Criado por você';
    default:
      return type;
  }
}

export interface FollowUpSummary {
  /** Pendentes com data no passado. */
  atrasados: number;
  /** Pendentes com data futura (ou sem data). */
  aFazer: number;
  /** Já concluídos. */
  concluidos: number;
}

export function summarize(reminders: FollowUpReminder[], now: Date = new Date()): FollowUpSummary {
  let atrasados = 0;
  let aFazer = 0;
  let concluidos = 0;
  for (const r of reminders) {
    if (r.isCompleted) concluidos += 1;
    else if (isOverdue(r, now)) atrasados += 1;
    else aFazer += 1;
  }
  return { atrasados, aFazer, concluidos };
}

/**
 * Lista os lembretes do próprio vendedor. A RLS já filtra por `seller_id`;
 * não mandamos o filtro no request para não depender do id do usuário aqui.
 */
export function useFollowUpReminders() {
  return useQuery({
    queryKey: FOLLOW_UP_QUERY_KEY,
    queryFn: async (): Promise<FollowUpReminder[]> => {
      const { records } = await dbInvoke<FollowUpRow>({
        table: 'follow_up_reminders',
        operation: 'select',
        select: SELECT,
        orderBy: { column: 'scheduled_for', ascending: true },
        secondaryOrderBy: { column: 'id', ascending: true },
        limit: 500,
      });
      return (records ?? []).map(mapReminder);
    },
    staleTime: 60_000,
  });
}

/** Concluir, reabrir e excluir lembrete. Quem cria é o cron `quote-followup-reminders`. */
/**
 * `Novo lembrete` dentro de um orcamento: agenda o retorno na data escolhida.
 * O servidor preenche `user_id`; `reminder_date` e o nome real da coluna.
 */
export function useFollowUpReminderMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: FOLLOW_UP_QUERY_KEY });

  const setCompleted = useMutation({
    mutationFn: async ({ id, completed }: { id: string; completed: boolean }) => {
      await dbInvokeSingle({
        table: 'follow_up_reminders',
        operation: 'update',
        id,
        data: {
          is_completed: completed,
          completed_at: completed ? new Date().toISOString() : null,
        },
      });
    },
    onSuccess: (_data, { completed }) => {
      invalidate();
      toast.success(completed ? 'Follow-up concluido' : 'Follow-up reaberto');
    },
    onError: () => toast.error('Nao foi possivel atualizar o follow-up'),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await dbInvokeDelete({ table: 'follow_up_reminders', id });
    },
    onSuccess: () => {
      invalidate();
      toast.success('Follow-up excluido');
    },
    onError: () => toast.error('Nao foi possivel excluir o follow-up'),
  });

  return { setCompleted, remove };
}


export function useCreateFollowUpReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      quoteId: string;
      date: string;
      title: string;
      notes?: string;
    }) => {
      await dbInvokeSingle({
        table: 'follow_up_reminders',
        operation: 'insert',
        data: {
          quote_id: input.quoteId,
          reminder_date: input.date,
          reminder_type: 'quote',
          title: input.title,
          description: input.notes?.trim() || null,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FOLLOW_UP_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['follow-up-reminders-cards'] });
      toast.success('Retorno agendado');
    },
    onError: () => toast.error('Nao foi possivel agendar o retorno'),
  });
}

