/**
 * Plano de volumes do frete: quantos cálculos por origem e resultado nos últimos 7 dias
 * (`frontend_telemetry`, evento gravado por `src/lib/freight/telemetry.ts`).
 */
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { FREIGHT_PLAN_EVENT_NAME, FREIGHT_PLAN_EVENT_TYPE } from '@/lib/freight/telemetry';

const DIAS = 7;
/** Acima desta fatia de "dados insuficientes" o cadastro de medidas precisa de atenção. */
const LIMITE_INSUFICIENTES = 0.2;
const TETO = 1000;

const ORIGENS = [
  ['quote', 'Orçamento'],
  ['kit', 'Montador de kit'],
  ['simulator', 'Simulador'],
] as const;

const STATUS = [
  ['ok', 'Calculados'],
  ['nao_cabe', 'Não cabe'],
  ['dados_insuficientes', 'Dados insuficientes'],
] as const;

interface PlanEvent {
  origin: string;
  status: string;
}

const campo = (metadata: unknown, nome: string): string => {
  const valor =
    typeof metadata === 'object' && metadata !== null ? Reflect.get(metadata, nome) : null;
  return typeof valor === 'string' ? valor : '';
};

async function lerEventos(): Promise<PlanEvent[]> {
  const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('frontend_telemetry')
    .select('metadata')
    .eq('event_type', FREIGHT_PLAN_EVENT_TYPE)
    .eq('name', FREIGHT_PLAN_EVENT_NAME)
    .gte('created_at', desde)
    .order('created_at', { ascending: false })
    .limit(TETO);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    origin: campo(row.metadata, 'origin'),
    status: campo(row.metadata, 'status'),
  }));
}

export function FreightPlanTelemetryCard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['freight-plan-telemetry'],
    queryFn: lerEventos,
    staleTime: 60_000,
  });

  const eventos = data ?? [];
  const conta = (origin: string, status: string) =>
    eventos.filter((e) => e.origin === origin && e.status === status).length;
  const insuficientes = eventos.filter((e) => e.status === 'dados_insuficientes').length;
  const fatia = eventos.length > 0 ? insuficientes / eventos.length : 0;

  return (
    <Card data-testid="freight-plan-telemetry-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <Package className="h-5 w-5 text-primary" aria-hidden="true" />
          Plano de frete — últimos {DIAS} dias
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {isLoading ? (
          <p role="status" className="text-muted-foreground">
            Carregando...
          </p>
        ) : isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <span className="text-destructive">Não foi possível ler os eventos de frete.</span>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : eventos.length === 0 ? (
          <p className="text-muted-foreground">Nenhum plano calculado no período.</p>
        ) : (
          <>
            {fatia > LIMITE_INSUFICIENTES && (
              <p role="alert" className="flex items-center gap-2 text-warning">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                {Math.round(fatia * 100)}% dos cálculos sem medida ou peso no cadastro.
              </p>
            )}
            <table className="w-full">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Origem</th>
                  {STATUS.map(([id, nome]) => (
                    <th key={id} className="py-2 text-right">
                      {nome}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ORIGENS.map(([origem, nome]) => (
                  <tr key={origem} className="border-b last:border-0">
                    <td className="py-2">{nome}</td>
                    {STATUS.map(([status]) => (
                      <td
                        key={status}
                        className="py-2 text-right font-mono"
                        data-testid={`freight-${origem}-${status}`}
                      >
                        {conta(origem, status)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {eventos.length === TETO && (
              <p className="text-xs text-muted-foreground">
                Mostrando os {TETO} cálculos mais recentes.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
