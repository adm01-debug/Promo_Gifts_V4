import { AlertCircle, AlertTriangle, PackageCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useKitDimensionsSummary } from '@/hooks/products/useKitDimensionsSummary';

function formatBox(d: {
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
}) {
  if (d.lengthMm === null && d.widthMm === null && d.heightMm === null) return '—';
  const part = (v: number | null) => (v === null ? '?' : String(v));
  return `${part(d.lengthMm)} × ${part(d.widthMm)} × ${part(d.heightMm)} mm`;
}

/** Resumo logistico do kit vindo do banco (fn_calculate_kit_dimensions). */
export function KitDimensionsSummaryCard({ kitId }: { kitId: string }) {
  const { data, isLoading, isError, refetch } = useKitDimensionsSummary(kitId);

  if (isLoading) {
    return <Skeleton className="h-28 w-full rounded-lg" data-testid="kit-summary-loading" />;
  }

  if (isError) {
    return (
      <div
        className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
        data-testid="kit-summary-error"
      >
        <span className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> Não foi possível calcular o resumo logístico.
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!data) {
    return (
      <div
        className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground"
        data-testid="kit-summary-empty"
      >
        Cadastre componentes para ver o resumo logístico do kit.
      </div>
    );
  }

  const pct = Math.max(0, Math.min(100, data.enrichmentPct));

  return (
    <div className="space-y-3 rounded-lg border bg-card p-3" data-testid="kit-summary">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-medium">
          <PackageCheck className="h-4 w-4 text-primary" /> Resumo logístico do kit
        </p>
        {!data.enrichmentComplete && (
          <Badge variant="outline" className="gap-1 text-[10px]" data-testid="kit-summary-alert">
            <AlertTriangle className="h-3 w-3" /> Medidas incompletas
          </Badge>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Componentes / peças</dt>
          <dd className="font-medium">
            {data.totalComponents} / {data.totalPieces}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Peso total</dt>
          <dd className="font-medium">{data.totalWeightG.toLocaleString('pt-BR')} g</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Embalagem externa</dt>
          <dd className="font-medium">{formatBox(data.packagingExt)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Embalagem interna</dt>
          <dd className="font-medium">{formatBox(data.packagingInt)}</dd>
        </div>
      </dl>
      {(data.packagingMaterial || data.materials.length > 0) && (
        <p className="text-xs text-muted-foreground">
          {data.packagingMaterial && <>Embalagem: {data.packagingMaterial}. </>}
          {data.materials.length > 0 && <>Materiais: {data.materials.join(', ')}.</>}
        </p>
      )}
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>Enriquecimento completo</span>
          <span data-testid="kit-summary-pct">{pct.toLocaleString('pt-BR')}%</span>
        </div>
        <Progress value={pct} className="h-1.5" />
      </div>
    </div>
  );
}
