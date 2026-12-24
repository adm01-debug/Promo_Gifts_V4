/**
 * MediaHealthCard — saúde das imagens e dos vídeos do catálogo em /admin/status, direto das RPCs
 * `check_image_quality_report` e `check_video_health`. O status vem do banco com emoji; a cor do
 * selo é decidida só por ele (classifyHealthStatus), sem parsear o texto.
 */
import { AlertTriangle, Film, ImageIcon, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useImageQualityReport } from '@/hooks/admin/useImageQualityReport';
import { useVideoHealth } from '@/hooks/admin/useVideoHealth';
import { classifyHealthStatus, type HealthLevel } from '@/lib/system/media-health';
import { cn } from '@/lib/utils';

const LEVEL_CLASS: Record<HealthLevel, string> = {
  ok: 'border-primary/30 bg-primary/15 text-primary',
  warning: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-600',
  problem: 'border-destructive/30 bg-destructive/15 text-destructive',
  info: 'border-muted bg-muted/40 text-muted-foreground',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge className={cn('whitespace-nowrap', LEVEL_CLASS[classifyHealthStatus(status)])}>
      {status}
    </Badge>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-2" data-testid="media-health-loading">
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-2/3" />
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
    >
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {message}
      </span>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}

export function ImageQualityCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useImageQualityReport();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <ImageIcon className="h-5 w-5" />
            Qualidade das imagens
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Imagens ativas de produto: dimensões, resolução mínima e peso.
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading && <LoadingRows />}
        {isError && (
          <ErrorBox
            message={`Falha ao ler o relatório de imagens: ${error instanceof Error ? error.message : 'erro desconhecido'}`}
            onRetry={() => refetch()}
          />
        )}
        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma verificação retornada.</p>
        )}
        {data?.map((row) => (
          <div
            key={row.check_name}
            className="flex items-center justify-between gap-3 border-b border-muted/40 py-2 last:border-0"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">{row.check_name}</p>
              <p className="text-xs text-muted-foreground">{row.details}</p>
            </div>
            <StatusBadge status={row.status} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function VideoHealthCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useVideoHealth();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Film className="h-5 w-5" />
            Saúde dos vídeos
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Vídeos de produto: processamento no Cloudflare, cobertura e qualidade.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <LoadingRows />}
        {isError && (
          <ErrorBox
            message={`Falha ao ler a saúde dos vídeos: ${error instanceof Error ? error.message : 'erro desconhecido'}`}
            onRetry={() => refetch()}
          />
        )}
        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma métrica retornada.</p>
        )}
        {data?.map((group) => (
          <section
            key={group.categoria}
            aria-label={group.categoria}
            data-testid={`video-health-${group.categoria}`}
          >
            <p className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {group.categoria}
              {(group.worst === 'problem' || group.worst === 'warning') && (
                <Badge className={LEVEL_CLASS[group.worst]}>
                  {group.worst === 'problem' ? 'problema' : 'atenção'}
                </Badge>
              )}
            </p>
            {group.rows.map((row) => (
              <div
                key={row.metrica}
                className="flex items-center justify-between gap-3 border-b border-muted/40 py-1.5 text-sm last:border-0"
              >
                <span>{row.metrica}</span>
                <span className="flex items-center gap-2">
                  <span className="font-medium tabular-nums">{row.valor}</span>
                  <StatusBadge status={row.status} />
                </span>
              </div>
            ))}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}
