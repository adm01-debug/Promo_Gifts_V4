/**
 * TecnicaRecomendadaCard — bloco "Técnica recomendada" do passo de especificações.
 * Top 3 de `fn_recomendar_tecnica` com motivo e alerta. Só aconselha: não altera
 * nem bloqueia a escolha das técnicas disponíveis no local.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useTecnicaRecomendada } from '@/hooks/simulator/useTecnicaRecomendada';
import {
  buildTecnicaRecomendadaParams,
  type ComplexidadeArte,
} from '@/lib/simulator/tecnicaRecomendadaParams';

interface TecnicaRecomendadaCardProps {
  productName?: string | null;
  categoryName?: string | null;
  nCores: number;
  quantity: number;
}

const OPCOES: ReadonlyArray<{ value: ComplexidadeArte; label: string }> = [
  { value: 'simples', label: 'Arte simples' },
  { value: 'complexa', label: 'Arte complexa' },
];

export function TecnicaRecomendadaCard({
  productName,
  categoryName,
  nCores,
  quantity,
}: TecnicaRecomendadaCardProps) {
  const [complexidade, setComplexidade] = useState<ComplexidadeArte>('simples');

  const params = useMemo(
    () =>
      buildTecnicaRecomendadaParams({ productName, categoryName, nCores, complexidade, quantity }),
    [productName, categoryName, nCores, complexidade, quantity],
  );
  const { data, isLoading, isError } = useTecnicaRecomendada(params);
  const top = (data ?? []).slice(0, 3);

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm" aria-label="Técnica recomendada">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-primary" />
          <h4 className="text-sm font-bold">Técnica recomendada</h4>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Complexidade da arte">
          {OPCOES.map((o) => (
            <Button
              key={o.value}
              size="sm"
              variant={complexidade === o.value ? 'default' : 'outline'}
              className="h-7 text-xs"
              aria-pressed={complexidade === o.value}
              onClick={() => setComplexidade(o.value)}
            >
              {o.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : isError ? (
        <p className="text-xs text-muted-foreground">
          Não foi possível calcular a recomendação agora. Escolha a técnica manualmente.
        </p>
      ) : top.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Sem recomendação segura para este cenário, escolha manualmente.
        </p>
      ) : (
        <ul className="space-y-2">
          {top.map((t, i) => (
            <li
              key={t.codigoTabela}
              className={cn(
                'rounded-xl border px-3 py-2',
                i === 0 ? 'border-primary/40 bg-primary/5' : 'border-border/50',
              )}
            >
              <div className="flex items-center gap-2">
                <Badge variant={i === 0 ? 'default' : 'secondary'} className="text-[10px]">
                  {t.rank}º
                </Badge>
                <span className="text-sm font-semibold">{t.nome}</span>
              </div>
              {t.motivo && <p className="mt-1 text-xs text-muted-foreground">{t.motivo}</p>}
              {t.alerta && (
                <p className="mt-1 flex items-start gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  {t.alerta}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[10px] text-muted-foreground/70">
        Sugestão automática. A escolha da técnica continua livre.
      </p>
    </section>
  );
}
