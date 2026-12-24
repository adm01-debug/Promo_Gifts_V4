import { useState } from 'react';
import { Mic, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useVoiceCommandStats,
  voicePct,
  type VoiceStatsWindow,
} from '@/pages/admin/telemetry/useVoiceCommandStats';

const WINDOW_OPTIONS: { value: VoiceStatsWindow; label: string }[] = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
];

export function VoiceCommandStatsCard() {
  const [days, setDays] = useState<VoiceStatsWindow>(30);
  const { data, isLoading, isError, isFetching, refetch } = useVoiceCommandStats(days);

  return (
    <Card data-testid="voice-command-stats-card">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Mic className="h-4 w-4 text-primary" />
          Comandos de voz
        </CardTitle>
        <div className="flex items-center gap-2">
          <ToggleGroup
            type="single"
            value={String(days)}
            onValueChange={(v) => {
              const opt = WINDOW_OPTIONS.find((o) => String(o.value) === v);
              if (opt) setDays(opt.value);
            }}
            size="sm"
          >
            {WINDOW_OPTIONS.map((opt) => (
              <ToggleGroupItem
                key={opt.value}
                value={String(opt.value)}
                className="h-7 px-2 text-xs"
              >
                {opt.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Atualizar comandos de voz"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="grid grid-cols-3 gap-3" data-testid="voice-command-stats-loading">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : isError ? (
          <Alert variant="destructive">
            <AlertTitle>Não foi possível carregar os comandos de voz</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>Falha ao consultar o agregado do período.</span>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : !data || data.total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum comando de voz no período
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-md border border-border p-3">
              <div className="text-2xl font-bold">{data.total}</div>
              <div className="text-xs text-muted-foreground">Total</div>
            </div>
            <div className="rounded-md border border-border p-3">
              <div className="text-2xl font-bold">{voicePct(data.success, data.total)}%</div>
              <div className="text-xs text-muted-foreground">Sucesso ({data.success})</div>
            </div>
            <div className="rounded-md border border-border p-3">
              <div className="text-2xl font-bold text-destructive">
                {voicePct(data.failed, data.total)}%
              </div>
              <div className="text-xs text-muted-foreground">Falha ({data.failed})</div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
