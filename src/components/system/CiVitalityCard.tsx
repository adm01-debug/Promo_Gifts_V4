/**
 * CiVitalityCard — vitalidade do GitHub Actions em /admin/status (DevRoute).
 *
 * Mostra o último veredito do cron `ci-vitality-monitor` (roda fora do Actions),
 * os alertas abertos, os workflows sem sucesso na janela e as últimas
 * verificações. Fonte: ci_vitality_snapshots / ci_vitality_alerts via RPC dev-only.
 */
import { Activity, AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCiVitality } from '@/hooks/admin/useCiVitality';
import { CI_VERDICT_LABEL, type CiVerdict } from '@/lib/system/ci-vitality';
import { cn } from '@/lib/utils';

function fmtData(iso: string): string {
  if (!iso) return '?';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtHoras(horas: number | null): string {
  if (horas === null) return 'nunca';
  return horas < 1 ? 'menos de 1 h' : `${horas} h`;
}

export function verdictBadgeClass(verdict: CiVerdict): string {
  if (verdict === 'ok') return 'border-primary/30 bg-primary/15 text-primary';
  if (verdict === 'fila_travada' || verdict === 'api_indisponivel') {
    return 'border-yellow-500/40 bg-yellow-500/10 text-yellow-600';
  }
  return 'border-destructive/30 bg-destructive/15 text-destructive';
}

export function CiVitalityCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useCiVitality();

  const latest = data?.snapshots.length ? data.snapshots[0] : null;
  const alertas = data?.alerts ?? [];
  const recentes = data?.snapshots.slice(0, 8) ?? [];
  const travados = latest?.workflows_sem_sucesso ?? [];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="h-5 w-5" />
            Vitalidade da CI (medida fora do GitHub Actions)
            {latest && <Badge className={verdictBadgeClass(latest.verdict)}>{CI_VERDICT_LABEL[latest.verdict]}</Badge>}
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Verificação de hora em hora por cron: detecta Actions fora do ar, fila travada e ausência de
          sucesso. Guarda 30 dias de histórico.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <Skeleton className="h-40 w-full" data-testid="ci-vitality-loading" />}

        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Falha ao ler a vitalidade da CI:{' '}
              {error instanceof Error ? error.message : 'erro desconhecido'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {data?.snapshots.length === 0 && (
          <p className="text-sm text-muted-foreground">
            O monitor ainda não registrou nenhuma verificação. Ele roda de hora em hora; se isso
            persistir, o cron `ci-vitality-monitor` não está agendado.
          </p>
        )}

        {latest && (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="flex items-center gap-1 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                {fmtData(latest.checked_at)}
              </span>
              <span className="text-muted-foreground">{latest.reason}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { rotulo: 'Em fila', valor: latest.runs_em_fila },
                { rotulo: 'Fila antiga', valor: latest.runs_fila_antiga },
                { rotulo: 'startup_failure', valor: latest.runs_startup_failure },
                { rotulo: 'Sem sucesso', valor: fmtHoras(latest.horas_sem_sucesso) },
              ].map((m) => (
                <div key={m.rotulo} className="rounded-lg border p-2">
                  <p className="text-xs text-muted-foreground">{m.rotulo}</p>
                  <p className="text-lg font-semibold tabular-nums">{m.valor}</p>
                </div>
              ))}
            </div>

            {alertas.length > 0 && (
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">Alertas abertos</p>
                {alertas.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 border-b border-muted/40 py-1.5 text-sm last:border-0"
                  >
                    <span className="text-muted-foreground">{a.reason}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-muted-foreground">{fmtData(a.aberto_em)}</span>
                      <Badge className={verdictBadgeClass(a.verdict)}>{CI_VERDICT_LABEL[a.verdict]}</Badge>
                    </span>
                  </div>
                ))}
              </div>
            )}

            {travados.length > 0 && (
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">
                  Workflows sem sucesso nas últimas 24 h
                </p>
                {travados.map((w) => (
                  <div
                    key={w.workflow}
                    className="flex items-center justify-between gap-3 border-b border-muted/40 py-1.5 text-sm last:border-0"
                  >
                    <span className="font-mono text-xs">{w.workflow}</span>
                    <span className="tabular-nums text-muted-foreground">{fmtHoras(w.horas_sem_sucesso)}</span>
                  </div>
                ))}
              </div>
            )}

            <div>
              <p className="mb-1 text-sm font-medium text-muted-foreground">Últimas verificações</p>
              {recentes.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 border-b border-muted/40 py-1.5 text-sm last:border-0"
                >
                  <span className="text-muted-foreground">{fmtData(s.checked_at)}</span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums text-xs text-muted-foreground">
                      fila {s.runs_em_fila} / total {s.runs_total}
                    </span>
                    <Badge className={verdictBadgeClass(s.verdict)}>{CI_VERDICT_LABEL[s.verdict]}</Badge>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
