/**
 * SupplierPipelineCard — "Saúde por fornecedor" em /system/status: raspagem do site da XBZ e da Só Marcas
 * (fn_dev_supplier_pipeline_health). Mostra contagens por camada, semáforo dos segredos do Vault
 * (presente/ausente, nunca o valor), cron ativo/inativo e avisos.
 */
import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Truck, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSupplierPipelineHealth } from '@/hooks/admin/useSupplierPipelineHealth';
import {
  somarcasAlerts,
  xbzAlerts,
  type SomarcasPipelineHealth,
  type SupplierEntry,
  type XbzPipelineHealth,
} from '@/lib/ops/supplier-pipeline-health';
import { cn } from '@/lib/utils';

const nf = new Intl.NumberFormat('pt-BR');

function n(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : nf.format(value);
}

function pct(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${value}%`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium tabular-nums">{value}</p>
    </div>
  );
}

function Semaforo({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      {ok ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
      ) : (
        <XCircle className="h-4 w-4 text-destructive" aria-hidden />
      )}
      {label}: {ok ? 'presente' : 'ausente'}
    </span>
  );
}

function SupplierBlock({
  title,
  alerts,
  error,
  children,
}: {
  title: string;
  alerts: string[];
  error: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-lg border p-3" data-testid={`supplier-block-${title}`}>
      <div className="flex items-center justify-between">
        <p className="font-medium">{title}</p>
        {error ? (
          <Badge className="border-destructive/30 bg-destructive/20 text-destructive">erro</Badge>
        ) : alerts.length > 0 ? (
          <Badge className="border-amber-500/40 bg-amber-500/10 text-amber-600">
            {alerts.length} aviso(s)
          </Badge>
        ) : (
          <Badge className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600">ok</Badge>
        )}
      </div>
      {error ? (
        <p className="text-sm text-destructive">Não foi possível ler este fornecedor: {error}</p>
      ) : (
        <>
          {children}
          {alerts.length > 0 && (
            <ul className="space-y-1 text-sm text-amber-600">
              {alerts.map((alert) => (
                <li key={alert} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {alert}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function XbzBlock({ entry }: { entry: SupplierEntry<XbzPipelineHealth> }) {
  const d = entry.data;
  return (
    <SupplierBlock title="XBZ" alerts={d ? xbzAlerts(d) : []} error={entry.error}>
      {d && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Bronze: processados"
              value={`${n(d.bronze.processed)} / ${n(d.bronze.total)}`}
            />
            <Stat label="Bronze: com falha" value={n(d.bronze.failed)} />
            <Stat
              label="Prata API: promovidos"
              value={`${n(d.silverApi.promoted)} / ${n(d.silverApi.total)}`}
            />
            <Stat label="Prata site: promovidos" value={pct(d.silverSite.pctPromoted)} />
            <Stat
              label="Imagens enviadas"
              value={`${n(d.stagingImages.uploaded)} / ${n(d.stagingImages.total)}`}
            />
            <Stat label="Imagens pendentes" value={n(d.stagingImages.pending)} />
            <Stat label="Imagens com erro" value={n(d.stagingImages.error)} />
            <Stat
              label="Cron fn_xbz_site_tick"
              value={
                d.cron ? (d.cron.active ? `ativo (${d.cron.schedule ?? '—'})` : 'inativo') : '—'
              }
            />
          </div>
        </div>
      )}
    </SupplierBlock>
  );
}

function SomarcasBlock({ entry }: { entry: SupplierEntry<SomarcasPipelineHealth> }) {
  const d = entry.data;
  return (
    <SupplierBlock title="Só Marcas" alerts={d ? somarcasAlerts(d) : []} error={entry.error}>
      {d && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <Semaforo ok={d.vault.jinaApiKey} label="jina_api_key" />
            <Semaforo ok={d.vault.smSessionCookie} label="sm_session_cookie" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Bronze: total" value={n(d.bronze.total)} />
            <Stat
              label="Bronze: falhas / pendentes"
              value={`${n(d.bronze.siteFailed)} / ${n(d.bronze.sitePending)}`}
            />
            <Stat
              label="Mapa de URLs"
              value={`${n(d.urlMap.withUrl)} / ${n(d.urlMap.total)} (${pct(d.urlMap.coveragePct)})`}
            />
            <Stat
              label="Ouro com URL do site"
              value={`${n(d.gold.withSiteUrl)} / ${n(d.gold.totalProducts)}`}
            />
            <Stat
              label="Última raspagem"
              value={
                d.bronze.lastScrapedAt
                  ? new Date(d.bronze.lastScrapedAt).toLocaleDateString('pt-BR')
                  : '—'
              }
            />
            <Stat
              label="Crons ativos"
              value={`${d.cronJobs.filter((job) => job.active).length} / ${d.cronJobs.length}`}
            />
          </div>
        </div>
      )}
    </SupplierBlock>
  );
}

export function SupplierPipelineCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useSupplierPipelineHealth();

  return (
    <Card data-testid="supplier-pipeline-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Truck className="h-5 w-5" />
            Saúde por fornecedor (raspagem)
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
          <div className="space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}

        {isError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Falha ao ler a saúde da raspagem por fornecedor:{' '}
            {error instanceof Error ? error.message : 'erro desconhecido'}
          </div>
        )}

        {data && (
          <>
            <XbzBlock entry={data.xbz} />
            <SomarcasBlock entry={data.somarcas} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
