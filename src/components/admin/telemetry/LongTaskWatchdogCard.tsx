/**
 * Card das travadas da interface (long tasks) no /admin/telemetria.
 *
 * `src/lib/telemetry/longTaskWatchdog.ts` já estava completo na main —
 * PerformanceObserver('longtask'), correlação de cada bloqueio com as chamadas
 * de bridge em voo e `describeLongTask` — e nenhuma tela o consumia, embora o
 * tooltip do `InstrumentationToggleButton` prometa pausar "bridge metrics +
 * long task watchdog". Este card é o consumidor que faltava: montá-lo liga o
 * observer (`subscribeLongTasks` faz lazy start) e ele segue coletando pelo
 * resto da sessão, inclusive ao navegar para outras telas.
 */
import { useSyncExternalStore, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Activity, RotateCcw, PauseCircle } from 'lucide-react';
import {
  clearLongTaskEvents,
  describeLongTask,
  getLongTaskEvents,
  subscribeLongTasks,
} from '@/lib/telemetry/longTaskWatchdog';
import {
  isInstrumentationPaused,
  subscribeInstrumentationPaused,
} from '@/lib/telemetry/instrumentationControl';

/** Quantas travadas mostrar — as mais recentes primeiro. */
const VISIBLE = 12;

export function LongTaskWatchdogCard() {
  const events = useSyncExternalStore(subscribeLongTasks, getLongTaskEvents, getLongTaskEvents);
  const paused = useSyncExternalStore(
    subscribeInstrumentationPaused,
    isInstrumentationPaused,
    isInstrumentationPaused,
  );

  const { recentes, pior } = useMemo(() => {
    const ordenadas = [...events].reverse();
    return {
      recentes: ordenadas.slice(0, VISIBLE),
      pior: events.reduce((max, e) => (e.durationMs > max ? e.durationMs : max), 0),
    };
  }, [events]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-muted-foreground" />
          Travadas da interface
        </CardTitle>
        <div className="flex items-center gap-2">
          {events.length > 0 && (
            <>
              <Badge variant="secondary">{events.length} nesta sessão</Badge>
              <Badge variant={pior >= 300 ? 'destructive' : 'outline'}>pior: {pior} ms</Badge>
            </>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => clearLongTaskEvents()}
            disabled={events.length === 0}
            aria-label="Limpar travadas registradas"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {paused && (
          <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            <PauseCircle className="h-3.5 w-3.5 shrink-0" />
            Instrumentação pausada: nenhuma travada nova será registrada até você retomar.
          </p>
        )}
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum travamento acima de 80 ms desde que esta página foi aberta. Navegue pelo sistema e
            volte aqui: a coleta continua ligada.
          </p>
        ) : (
          <ul className="space-y-1">
            {recentes.map((e) => (
              <li
                key={e.id}
                className="break-all rounded-md bg-muted/50 px-2 py-1 font-mono text-[11px] leading-relaxed"
              >
                {describeLongTask(e)}
              </li>
            ))}
          </ul>
        )}
        {events.length > VISIBLE && (
          <p className="text-xs text-muted-foreground">
            Mostrando as {VISIBLE} mais recentes de {events.length}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
