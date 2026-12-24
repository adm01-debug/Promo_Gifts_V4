import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, Tags } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  SPOT_CUSTOMIZATION_STALE_DAYS,
  idadeEmDias,
  isSpotBronzeStale,
  isSpotCustomizationStale,
  useSpotCustomizationStatus,
} from '@/hooks/admin/useSpotCustomizationStatus';

const fmt = (iso: string | null) =>
  iso ? format(new Date(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : 'nunca';

export function SpotCustomizationStatusCard() {
  const { data, isLoading, isError } = useSpotCustomizationStatus();
  const stale = data ? isSpotCustomizationStale(data) : false;
  const statuses = Object.entries(data?.raw_by_status ?? {});

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Tags className="h-4 w-4" />
          Preço de gravação da Spot
        </CardTitle>
        <CardDescription>
          Tabelas de preço de gravação do fornecedor (bronze) e preços por produto (gold).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="h-16 animate-pulse rounded bg-muted/30" />
        ) : isError || !data ? (
          <p className="text-sm text-destructive">Não foi possível ler o estado do pipeline.</p>
        ) : (
          <>
            {stale && (
              <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span>
                  {isSpotBronzeStale(data)
                    ? (data.raw_age_days === null
                        ? 'Nenhum lote de preço de gravação recebido.'
                        : `Último lote há ${data.raw_age_days} dias (limite ${SPOT_CUSTOMIZATION_STALE_DAYS}).`)
                    : `Bronze em dia, mas os preços por produto (gold) estão parados há ${idadeEmDias(data.prices_last_updated_at) ?? '?'} dias (limite ${SPOT_CUSTOMIZATION_STALE_DAYS}) — a promoção não está rodando.`}{' '}
                  Os preços de gravação da Spot não estão sendo atualizados.
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border p-3">
                <p className="text-[11px] text-muted-foreground">Tabelas de preço (bronze)</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {statuses.length === 0 ? (
                    <span className="text-sm">0</span>
                  ) : (
                    statuses.map(([s, n]) => (
                      <Badge key={s} variant="secondary" className="text-xs">
                        {s}: {n}
                      </Badge>
                    ))
                  )}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Último lote: {fmt(data.raw_last_updated_at)}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-[11px] text-muted-foreground">Opções por produto (bronze)</p>
                <p className="text-lg font-semibold">{data.options_raw_count}</p>
                <p className="text-[11px] text-muted-foreground">
                  Última carga: {fmt(data.options_raw_last_imported_at)}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-[11px] text-muted-foreground">Preços por produto (gold)</p>
                <p className="text-lg font-semibold">{data.prices_count}</p>
                <p className="text-[11px] text-muted-foreground">
                  Atualizado: {fmt(data.prices_last_updated_at)}
                </p>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
