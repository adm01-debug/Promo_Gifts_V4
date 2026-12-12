/**
 * AiDescriptionCoveragePanel — cobertura das descrições de produto geradas por IA
 * (RPC `get_ai_generation_stats`): totais, % concluído, top categorias, versões e tokens.
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, FileText } from 'lucide-react';
import { useAiGenerationStats } from '@/hooks/intelligence/useAiGenerationStats';

const fmt = (n: number) => n.toLocaleString('pt-BR');

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border/50 bg-card/60 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AiDescriptionCoveragePanel() {
  const { data, isLoading, error, refetch, isFetching } = useAiGenerationStats();

  return (
    <Card data-testid="ai-description-coverage-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-primary" />
          Cobertura das descrições geradas por IA
        </CardTitle>
        <CardDescription>
          Quantos produtos já têm descrição gerada pela esteira de enriquecimento.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="space-y-3" data-testid="ai-coverage-loading">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error || !data ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar a cobertura</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>{error instanceof Error ? error.message : 'Erro desconhecido.'}</span>
              <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Tile label="Produtos" value={fmt(data.totalProducts)} />
              <Tile label="Com descrição IA" value={fmt(data.withAiDescription)} />
              <Tile label="Pendentes" value={fmt(data.pendingGeneration)} />
              <Tile label="Concluído" value={`${data.percentageComplete.toFixed(1)}%`} />
            </div>
            <Progress
              value={Math.min(100, Math.max(0, data.percentageComplete))}
              aria-label="Percentual de produtos com descrição IA"
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Top 10 categorias
                </p>
                {data.byCategory.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Sem categorias com produtos.
                  </p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border/50 text-xs text-muted-foreground">
                        <th className="px-2 py-1 text-left font-medium">Categoria</th>
                        <th className="px-2 py-1 text-right font-medium">Total</th>
                        <th className="px-2 py-1 text-right font-medium">Com IA</th>
                        <th className="px-2 py-1 text-right font-medium">Pendentes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.byCategory.map((c) => (
                        <tr key={c.category} className="border-b border-border/20">
                          <td className="px-2 py-1">{c.category}</td>
                          <td className="px-2 py-1 text-right">{fmt(c.total)}</td>
                          <td className="px-2 py-1 text-right">{fmt(c.withAi)}</td>
                          <td className="px-2 py-1 text-right font-medium">{fmt(c.pending)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Versões da descrição
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {data.versions.map((v) => (
                      <span
                        key={v.version}
                        className="rounded-md border border-border/40 bg-muted/40 px-2 py-1 text-xs"
                      >
                        {v.version === 0 ? 'Sem IA' : `v${v.version}`}: {fmt(v.count)}
                      </span>
                    ))}
                  </div>
                </div>
                {data.history ? (
                  <div className="grid grid-cols-3 gap-3">
                    <Tile label="Gerações" value={fmt(data.history.totalVersions)} />
                    <Tile label="Tokens" value={fmt(data.history.totalTokens)} />
                    <Tile
                      label="Tempo médio"
                      value={`${(data.history.avgGenerationMs / 1000).toFixed(1)} s`}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Sem histórico de gerações registrado ainda.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
