/**
 * Card "Esteira de imagens XBZ" em /admin/cloudflare-images: mostra a fila
 * `xbz_gallery_staging` (alimentada por `fn_xbz_run_image_cycle`) por status.
 * Estados: skeleton, erro com "Tentar de novo" e vazio.
 */
import { RefreshCw } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useXbzImageStaging, type XbzStagingCounts } from '@/hooks/admin/useXbzImageStaging';
import { cn } from '@/lib/utils';

export function buildXbzBadges(counts: XbzStagingCounts) {
  return [
    { key: 'pending', label: 'Pendentes', value: counts.pending, error: false },
    { key: 'uploading', label: 'Enviando', value: counts.uploading, error: false },
    { key: 'uploaded', label: 'Enviadas', value: counts.uploaded, error: false },
    { key: 'error', label: 'Com erro', value: counts.error, error: counts.error > 0 },
  ];
}

export function XbzStagingCard() {
  const { data, isLoading, isError, isFetching, refetch } = useXbzImageStaging();

  return (
    <Card data-testid="xbz-staging-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Esteira de imagens XBZ (galeria)</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex flex-wrap gap-2" data-testid="xbz-staging-loading">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-28" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex items-center gap-3 text-sm text-destructive" role="alert">
            Não foi possível carregar a esteira XBZ.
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
          <p className="text-sm text-muted-foreground">Nenhuma imagem XBZ na esteira.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {buildXbzBadges(data).map((b) => (
              <Badge
                key={b.key}
                variant={b.error ? 'destructive' : 'outline'}
                data-testid={`xbz-staging-badge-${b.key}`}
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
