/**
 * ConversionFunnel — Funil visual Search → View → Quote → Order.
 *
 * A fonte é a RPC `fn_get_conversion_funnel` (SECURITY DEFINER, EXECUTE para
 * `authenticated`): uma chamada devolve as 4 etapas, a variação contra o período
 * anterior e a taxa de cada etapa. Substitui as 4 contagens diretas, que
 * mostravam Buscas = 0 para o vendedor (RLS de `search_analytics` é só de gestor)
 * e não tinham comparação com o período anterior.
 *
 * Escopo: gestor/admin chamam sem `p_user_id` (equipe inteira); os demais passam o
 * próprio id, então o recorte por vendedor não depende só da guarda do banco.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Filter,
  Search,
  Eye,
  FileText,
  ShoppingBag,
  ArrowDown,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import {
  buildDemoFunnel,
  parseConversionFunnel,
  type ConversionFunnelData,
  type FunnelStageKey,
} from '@/lib/intelligence/conversion-funnel';

interface ConversionFunnelProps {
  days: number;
}

interface FunnelStage {
  key: FunnelStageKey;
  label: string;
  icon: typeof Search;
  count: number;
  growthPct: number | null;
  conversionFromPrev: number | null;
  bgClass: string; // estático para Tailwind JIT
  bgSoftClass: string;
  iconClass: string;
}

// Mapa estático de cores (evita purge JIT)
const STAGE_STYLES = {
  searches: {
    bgClass: 'bg-chart-2/15',
    bgSoftClass: 'bg-chart-2/30',
    iconClass: 'text-chart-2',
  },
  views: {
    bgClass: 'bg-primary/15',
    bgSoftClass: 'bg-primary/30',
    iconClass: 'text-primary',
  },
  quotes: {
    bgClass: 'bg-chart-3/15',
    bgSoftClass: 'bg-chart-3/30',
    iconClass: 'text-chart-3',
  },
  orders: {
    bgClass: 'bg-success/15',
    bgSoftClass: 'bg-success/30',
    iconClass: 'text-success',
  },
} as const;

/** Texto da taxa de cada etapa: a base da conversão muda por etapa (ver a RPC). */
const CONVERSION_LABEL: Record<FunnelStageKey, ((pct: string) => string) | null> = {
  searches: null,
  views: (pct) => `${pct}% de visualizações por busca`,
  quotes: (pct) => `${pct}% de orçamentos por produto visto`,
  orders: (pct) => `${pct}% dos orçamentos viraram pedido`,
};

function formatPct(valor: number): string {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

export function ConversionFunnel({ days }: ConversionFunnelProps) {
  // BUG-HEAD-GUARD FIX (2026-06-23): sem JWT/papéis validados a RPC não roda.
  const { rolesLoaded, user, isSupervisorOrAbove } = useAuth();
  const userId = user?.id ?? null;
  // Gestor/admin: equipe inteira (sem p_user_id). Demais: o próprio id.
  const scopeUserId = isSupervisorOrAbove ? null : userId;

  const {
    data,
    isPending: isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['conversion-funnel', days, scopeUserId],
    queryFn: async (): Promise<ConversionFunnelData> => {
      const { isDemoMode, MOCK_FUNNEL } = await import('@/pages/trends/trends-mock');
      if (isDemoMode()) {
        return buildDemoFunnel({
          searches: 3_421,
          views: MOCK_FUNNEL.views,
          quotes: MOCK_FUNNEL.quotes,
          orders: MOCK_FUNNEL.orders,
        });
      }
      const { data: payload, error } = await supabase.rpc('fn_get_conversion_funnel', {
        p_days: days,
        ...(scopeUserId ? { p_user_id: scopeUserId } : {}),
      });
      if (error) throw error;
      return parseConversionFunnel(payload);
    },
    enabled: rolesLoaded && (isSupervisorOrAbove || userId !== null),
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const stages: FunnelStage[] = [
    {
      key: 'searches',
      label: 'Buscas',
      icon: Search,
      count: data?.stages.searches.count ?? 0,
      growthPct: data?.stages.searches.growthPct ?? null,
      conversionFromPrev: data?.stages.searches.conversionFromPrev ?? null,
      ...STAGE_STYLES.searches,
    },
    {
      key: 'views',
      label: 'Visualizações',
      icon: Eye,
      count: data?.stages.views.count ?? 0,
      growthPct: data?.stages.views.growthPct ?? null,
      conversionFromPrev: data?.stages.views.conversionFromPrev ?? null,
      ...STAGE_STYLES.views,
    },
    {
      key: 'quotes',
      label: 'Orçamentos',
      icon: FileText,
      count: data?.stages.quotes.count ?? 0,
      growthPct: data?.stages.quotes.growthPct ?? null,
      conversionFromPrev: data?.stages.quotes.conversionFromPrev ?? null,
      ...STAGE_STYLES.quotes,
    },
    {
      key: 'orders',
      label: 'Pedidos',
      icon: ShoppingBag,
      count: data?.stages.orders.count ?? 0,
      growthPct: data?.stages.orders.growthPct ?? null,
      conversionFromPrev: data?.stages.orders.conversionFromPrev ?? null,
      ...STAGE_STYLES.orders,
    },
  ];

  const maxCount = Math.max(...stages.map((s) => s.count), 1);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Filter className="h-4 w-4 text-primary" />
          Funil de Conversão
        </CardTitle>
        <CardDescription className="text-xs">
          Jornada do cliente nos últimos {days} dias
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3" data-testid="funil-loading">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div
            className="flex flex-col items-center gap-2 py-8 text-muted-foreground"
            data-testid="funil-error"
          >
            <AlertTriangle className="h-8 w-8 opacity-30" />
            <p className="text-xs">Não foi possível carregar o funil de conversão.</p>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => refetch()}
              disabled={isRefetching}
            >
              Tentar de novo
            </Button>
          </div>
        ) : stages.every((s) => s.count === 0) ? (
          <div
            className="flex flex-col items-center py-8 text-muted-foreground"
            data-testid="funil-empty"
          >
            <Filter className="mb-2 h-8 w-8 opacity-30" />
            <p className="text-xs">Sem dados no período</p>
            <p className="mt-1 text-[10px] opacity-70">
              Nenhuma busca, visualização, orçamento ou pedido nos últimos {days} dias.
            </p>
          </div>
        ) : (
          <div className="space-y-2" data-testid="funil-stages">
            {stages.map((stage, index) => {
              const widthPercent = maxCount > 0 ? Math.max((stage.count / maxCount) * 100, 8) : 8;
              const Icon = stage.icon;
              const labelFor = CONVERSION_LABEL[stage.key];
              const conversionLabel =
                index > 0 && stage.conversionFromPrev !== null && labelFor
                  ? labelFor(formatPct(stage.conversionFromPrev))
                  : '—';

              return (
                <div key={stage.key}>
                  {index > 0 && (
                    <div
                      className="my-1 ml-2 flex items-center gap-2 text-[10px] text-muted-foreground"
                      data-testid={`funil-conversao-${stage.key}`}
                    >
                      <ArrowDown className="h-3 w-3" />
                      <span>{conversionLabel}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex h-12 items-center rounded-lg px-3 transition-all ${stage.bgClass}`}
                      style={{ width: `${widthPercent}%`, minWidth: '180px' }}
                    >
                      <div className={`mr-3 rounded-md p-1.5 ${stage.bgSoftClass}`}>
                        <Icon className={`h-4 w-4 ${stage.iconClass}`} />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs font-medium leading-none">{stage.label}</p>
                        <p className="mt-0.5 text-base font-bold leading-tight">
                          {stage.count.toLocaleString('pt-BR')}
                        </p>
                      </div>
                    </div>
                    {stage.growthPct !== null && (
                      <Badge
                        variant="outline"
                        className={`shrink-0 gap-1 text-[10px] ${
                          stage.growthPct >= 0
                            ? 'border-success/30 text-success'
                            : 'border-destructive/30 text-destructive'
                        }`}
                        title="Variação contra o período anterior de mesma duração"
                        data-testid={`funil-crescimento-${stage.key}`}
                      >
                        {stage.growthPct >= 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {stage.growthPct > 0 ? '+' : ''}
                        {formatPct(stage.growthPct)}%
                      </Badge>
                    )}
                  </div>
                  {stage.key === 'views' && (data?.uniqueProducts ?? 0) > 0 && (
                    <p
                      className="ml-2 mt-0.5 text-[10px] text-muted-foreground"
                      data-testid="funil-produtos-unicos"
                    >
                      {(data?.uniqueProducts ?? 0).toLocaleString('pt-BR')} produtos únicos vistos
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {!isLoading && !isError && data && data.stages.searches.count > 0 && (
          <div className="mt-4 border-t border-border/50 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Conversão total (busca → pedido):</span>
              <span className="font-bold text-success">
                {((data.stages.orders.count / data.stages.searches.count) * 100).toFixed(2)}%
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
