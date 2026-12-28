/**
 * Picos de demanda com risco de ruptura, pela RPC `fn_rupture_anomalia_report`
 * (só o fornecedor preferencial de cada variação, no máximo 200 linhas).
 * A RPC não devolve preço nem custo.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Activity } from 'lucide-react';
import { IntelligenceEmptyState } from './IntelligenceEmptyState';

const MAX_ROWS = 10;

const formatNumber = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export function RuptureAnomalyCard({ supplierName }: { supplierName?: string | null }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['rupture-anomaly-report'],
    staleTime: 1000 * 60 * 5,
    retry: 1,
    queryFn: async () => {
      const { data: rows, error } = await supabase.rpc('fn_rupture_anomalia_report');
      if (error) throw error;
      return rows ?? [];
    },
  });

  const rows = (data ?? []).filter((row) => !supplierName || row.supplier_name === supplierName);
  const visible = rows.slice(0, MAX_ROWS);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <div className="skin-icon flex h-7 w-7 items-center justify-center rounded-lg">
                <Activity className="h-3.5 w-3.5" />
              </div>
              Picos de demanda com risco de ruptura
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs">
              {supplierName ? `Fornecedor "${supplierName}" · ` : ''}saída recente acima da média do
              item
            </CardDescription>
          </div>
          {rows.length > 0 && <Badge variant="outline">{rows.length} itens</Badge>}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2" data-testid="picos-ruptura-loading">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10 rounded" />
            ))}
          </div>
        ) : isError ? (
          <p className="py-6 text-center text-xs text-muted-foreground" role="alert">
            Não foi possível carregar os picos de demanda.
          </p>
        ) : !visible.length ? (
          <IntelligenceEmptyState
            title="Sem picos de demanda"
            description="Nenhum item com saída fora do padrão e risco de ruptura agora."
          />
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((row) => (
              <li key={row.vss_id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {row.supplier_sku} · {row.supplier_name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{row.descricao_anomalia}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Estoque {formatNumber(Number(row.stock_total))} · cobertura{' '}
                    {formatNumber(Number(row.cobertura_dias))} dias
                  </p>
                </div>
                <Badge
                  variant={row.nivel_alerta === 'RUPTURA' ? 'destructive' : 'outline'}
                  className="shrink-0 text-[10px]"
                >
                  {row.nivel_alerta}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {rows.length > visible.length && (
          <p className="pt-2 text-center text-[11px] text-muted-foreground">
            Mostrando os {visible.length} picos mais fortes de {rows.length}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
