/**
 * Card "Fila de importação de vídeos" (`fn_video_queue_stats`) em /admin/video-variantes.
 * Estados: skeleton (carregando), erro com "Tentar de novo" e vazio ("Nenhum vídeo na fila").
 */
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DEFAULT_VIDEO_QUEUE_SUPPLIER,
  VIDEO_QUEUE_SUPPLIERS,
  useVideoQueueStats,
  type VideoQueueStats,
} from '@/hooks/admin/useVideoQueueStats';
import { cn } from '@/lib/utils';

/** Os 7 contadores exibidos; `error` destaca em vermelho só quando há falha. */
export function buildQueueBadges(stats: VideoQueueStats) {
  return [
    { key: 'pending', label: 'Pendentes', value: stats.pending, error: false },
    { key: 'downloading', label: 'Baixando', value: stats.downloading, error: false },
    { key: 'uploading', label: 'Enviando', value: stats.uploading, error: false },
    { key: 'done', label: 'Prontos', value: stats.done, error: false },
    { key: 'linked', label: 'Vinculados', value: stats.linked, error: false },
    { key: 'error', label: 'Com erro', value: stats.errorCount, error: stats.errorCount > 0 },
    { key: 'products', label: 'Produtos com vídeo', value: stats.productsLinked, error: false },
  ];
}

export function VideoQueueStatsCard() {
  const [supplier, setSupplier] = useState<string>(DEFAULT_VIDEO_QUEUE_SUPPLIER);
  const { data, isLoading, isError, isFetching, refetch } = useVideoQueueStats(supplier);

  return (
    <Card data-testid="video-queue-stats-card">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-lg">Fila de importação de vídeos</CardTitle>
        <Select value={supplier} onValueChange={setSupplier}>
          <SelectTrigger className="h-8 w-[160px]" aria-label="Fornecedor da fila">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VIDEO_QUEUE_SUPPLIERS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex flex-wrap gap-2" data-testid="video-queue-stats-loading">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-28" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex items-center gap-3 text-sm text-destructive" role="alert">
            Não foi possível carregar a fila de vídeos.
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
              Tentar de novo
            </Button>
          </div>
        ) : !data || data.total === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum vídeo na fila
            {data && data.productsLinked > 0
              ? ` (${data.productsLinked.toLocaleString('pt-BR')} produtos já têm vídeo).`
              : '.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {buildQueueBadges(data).map((b) => (
              <Badge
                key={b.key}
                variant={b.error ? 'destructive' : 'outline'}
                data-testid={`video-queue-badge-${b.key}`}
                className="gap-1.5"
              >
                <span className="font-normal">{b.label}</span>
                <span className="font-semibold">{b.value.toLocaleString('pt-BR')}</span>
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
