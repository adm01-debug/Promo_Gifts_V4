/**
 * /orcamentos/follow-ups — fila de follow-up do vendedor.
 *
 * O cron `quote-followup-reminders` grava um lembrete por orçamento enviado há
 * 2+ dias sem abertura ou sem resposta do cliente. Até aqui esses lembretes
 * ficavam só no banco: esta tela é o consumo deles.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlarmClock,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';

import { NewFollowUpDialog } from '@/components/quotes/NewFollowUpDialog';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FOLLOW_UP_QUERY_KEY,
  isOverdue,
  reminderTypeLabel,
  summarize,
  useFollowUpReminderMutations,
  useFollowUpReminders,
  type FollowUpReminder,
} from '@/hooks/quotes/useFollowUpReminders';

type Aba = 'a-fazer' | 'atrasados' | 'concluidos';

/** Guard em vez de `as Aba` (baseline `as <Tipo>`): valor fora da lista é ignorado. */
function isAba(value: string): value is Aba {
  return value === 'a-fazer' || value === 'atrasados' || value === 'concluidos';
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function diasDeAtraso(iso: string | null, now: Date = new Date()): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  return diff > 0 ? diff : null;
}

function ReminderCard({ reminder }: { reminder: FollowUpReminder }) {
  const { setCompleted, remove } = useFollowUpReminderMutations();
  const atrasado = isOverdue(reminder);
  const atraso = atrasado ? diasDeAtraso(reminder.scheduledFor) : null;

  return (
    <Card data-testid="follow-up-card" className={atrasado ? 'border-warning/40' : undefined}>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-foreground">{reminder.title}</span>
            <Badge variant="outline">{reminderTypeLabel(reminder.reminderType)}</Badge>
            {atrasado ? (
              <Badge className="border-warning/30 bg-warning/10 text-warning" variant="outline">
                {atraso ? `${atraso} dia(s) em atraso` : 'Atrasado'}
              </Badge>
            ) : null}
            {reminder.isCompleted ? (
              <Badge className="border-success/30 bg-success/10 text-success" variant="outline">
                Concluído
              </Badge>
            ) : null}
          </div>
          {reminder.notes ? (
            <p className="text-sm text-muted-foreground">{reminder.notes}</p>
          ) : null}
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarClock className="h-3 w-3" />
            Para {formatDate(reminder.scheduledFor)}
            {reminder.isCompleted && reminder.completedAt
              ? ` · concluído em ${formatDate(reminder.completedAt)}`
              : ''}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {reminder.quoteId ? (
            <Button asChild size="sm" variant="outline">
              <Link to={`/orcamentos/${reminder.quoteId}`}>
                <ExternalLink className="mr-1 h-3.5 w-3.5" /> Abrir orçamento
              </Link>
            </Button>
          ) : null}
          {reminder.isCompleted ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={setCompleted.isPending}
              onClick={() => setCompleted.mutate({ id: reminder.id, completed: false })}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reabrir
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={setCompleted.isPending}
              onClick={() => setCompleted.mutate({ id: reminder.id, completed: true })}
            >
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Concluir
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            aria-label="Excluir follow-up"
            disabled={remove.isPending}
            onClick={() => remove.mutate(reminder.id)}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function FollowUpsPage() {
  const { data, isLoading, error, isFetching } = useFollowUpReminders();
  const qc = useQueryClient();
  const [aba, setAba] = useState<Aba>('atrasados');
  const [novoAberto, setNovoAberto] = useState(false);

  const reminders = useMemo(() => data ?? [], [data]);
  const resumo = useMemo(() => summarize(reminders), [reminders]);

  const listas = useMemo(() => {
    const atrasados: FollowUpReminder[] = [];
    const aFazer: FollowUpReminder[] = [];
    const concluidos: FollowUpReminder[] = [];
    for (const r of reminders) {
      if (r.isCompleted) concluidos.push(r);
      else if (isOverdue(r)) atrasados.push(r);
      else aFazer.push(r);
    }
    return { atrasados, 'a-fazer': aFazer, concluidos };
  }, [reminders]);

  const visiveis = listas[aba];

  return (
    <>
      <PageSEO
        title="Follow-ups"
        description="Orçamentos que precisam de um retorno seu."
        path="/orcamentos/follow-ups"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1400px] animate-fade-in space-y-4 px-3 py-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1
              data-testid="page-title-follow-ups"
              className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            >
              <AlarmClock className="h-7 w-7 text-primary" />
              Follow-ups
            </h1>
            <p className="text-sm text-muted-foreground">
              Orçamentos enviados que o cliente ainda não respondeu. Atualizado todo dia pela manhã.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isFetching}
              onClick={() => qc.invalidateQueries({ queryKey: FOLLOW_UP_QUERY_KEY })}
            >
              <RefreshCw className={`mr-1 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <Button size="sm" onClick={() => setNovoAberto(true)}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Novo lembrete
            </Button>
          </div>
        </div>
        {novoAberto && <NewFollowUpDialog open onOpenChange={setNovoAberto} />}

        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Atrasados</CardDescription>
              <CardTitle data-testid="kpi-atrasados" className="text-3xl text-warning">
                {resumo.atrasados}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>A fazer</CardDescription>
              <CardTitle data-testid="kpi-a-fazer" className="text-3xl">
                {resumo.aFazer}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Concluídos</CardDescription>
              <CardTitle data-testid="kpi-concluidos" className="text-3xl text-success">
                {resumo.concluidos}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs
          value={aba}
          onValueChange={(v) => {
            if (isAba(v)) setAba(v);
          }}
        >
          <TabsList>
            <TabsTrigger value="atrasados">Atrasados ({resumo.atrasados})</TabsTrigger>
            <TabsTrigger value="a-fazer">A fazer ({resumo.aFazer})</TabsTrigger>
            <TabsTrigger value="concluidos">Concluídos ({resumo.concluidos})</TabsTrigger>
          </TabsList>
        </Tabs>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <Card>
            <CardContent className="p-6 text-sm text-destructive">
              Não foi possível carregar seus follow-ups. Tente atualizar.
            </CardContent>
          </Card>
        ) : visiveis.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              {aba === 'concluidos'
                ? 'Nenhum follow-up concluído ainda.'
                : 'Nada pendente aqui. Os orçamentos enviados estão em dia.'}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {visiveis.map((r) => (
              <ReminderCard key={r.id} reminder={r} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
