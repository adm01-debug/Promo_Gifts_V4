import { useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DEPARA_PERIODOS,
  percentFinal,
  useCodigosSemMapeamento,
  useDeparaCobertura,
  type DeparaCoberturaRow,
} from '@/hooks/products/useDeparaCobertura';
import { cn } from '@/lib/utils';

const MOTIVO_LABEL = {
  sem_cadastro: 'Não cadastrado',
  sem_destino: 'Sem destino',
} as const;

const plural = (qtd: number, um: string, varios: string) => `${qtd} ${qtd === 1 ? um : varios}`;

function CodigosSemMapeamentoList({ dias, supplierId }: { dias: number; supplierId: string }) {
  const codigos = useCodigosSemMapeamento(dias, supplierId, true);

  if (codigos.isLoading) {
    return (
      <div className="space-y-2" data-testid="codigos-loading">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </div>
    );
  }
  if (codigos.error) {
    return (
      <div className="text-sm" data-testid="codigos-error">
        <p>Não foi possível carregar os códigos.</p>
        <Button
          variant="link"
          className="h-auto p-0"
          onClick={() => {
            void codigos.refetch();
          }}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }
  const lista = codigos.data ?? [];
  if (lista.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="codigos-empty">
        Nenhum código sem mapeamento no período.
      </p>
    );
  }
  return (
    <ul className="max-h-64 space-y-1 overflow-y-auto pr-1" data-testid="codigos-list">
      {lista.map((c) => (
        <li
          key={c.codigo}
          className="flex items-start justify-between gap-2 text-sm"
          data-testid="codigo-item"
        >
          <span className="min-w-0">
            <span className="break-all font-mono text-xs">{c.codigo}</span>
            {c.nome && c.nome !== c.codigo && (
              <span className="block text-xs text-muted-foreground">{c.nome}</span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <Badge variant={c.motivo === 'sem_cadastro' ? 'outline' : 'secondary'}>
              {MOTIVO_LABEL[c.motivo] ?? c.motivo}
            </Badge>
            <span className="w-24 text-right text-xs text-muted-foreground">
              {plural(c.produtos, 'produto', 'produtos')}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function FornecedorCard({ row, dias }: { row: DeparaCoberturaRow; dias: number }) {
  const [aberto, setAberto] = useState(false);
  const pct = percentFinal(row);

  return (
    <Card data-testid="cobertura-card">
      <CardContent className="space-y-3 p-4">
        <p className="font-medium" data-testid="cobertura-fornecedor">
          {row.supplierName}
        </p>

        {pct === null ? (
          <p className="text-sm text-muted-foreground" data-testid="cobertura-sem-novos">
            Nenhum produto novo no período.
          </p>
        ) : (
          <div>
            <p
              className={cn(
                'text-3xl font-bold',
                pct >= 90 ? 'text-success' : pct >= 60 ? 'text-warning' : 'text-destructive',
              )}
              data-testid="cobertura-pct"
            >
              {pct}%
            </p>
            <p className="text-sm text-muted-foreground">
              dos {plural(row.novos, 'produto novo chegou', 'produtos novos chegaram')} em
              subcategoria final
            </p>
            <p className="mt-1 text-sm" data-testid="cobertura-novos-detalhe">
              {plural(row.novosMae, 'novo', 'novos')} em categoria-mãe ·{' '}
              {plural(row.novosSem, 'novo', 'novos')} sem categoria
            </p>
          </div>
        )}

        <p className="text-sm" data-testid="cobertura-ativos-mae">
          <span className="font-semibold">{row.ativosMae}</span>{' '}
          {row.ativosMae === 1
            ? 'produto ativo parado em categoria-mãe'
            : 'produtos ativos parados em categoria-mãe'}
        </p>

        {row.codigosSemMapeamento === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="cobertura-codigos-ok">
            Todos os códigos das cargas do período têm destino.
          </p>
        ) : (
          <Collapsible open={aberto} onOpenChange={setAberto}>
            <CollapsibleTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-between"
                data-testid="cobertura-codigos-toggle"
              >
                <span>
                  {plural(
                    row.codigosSemMapeamento,
                    'código do fornecedor sem mapeamento',
                    'códigos do fornecedor sem mapeamento',
                  )}
                </span>
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform', aberto && 'rotate-180')}
                  aria-hidden
                />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3">
              <CodigosSemMapeamentoList dias={dias} supplierId={row.supplierId} />
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
    </Card>
  );
}

/** Cobertura do de-para de categoria por fornecedor, acima da fila de /admin/categoria-a-revisar. */
export function DeparaCoberturaPanel() {
  const [dias, setDias] = useState<number>(30);
  const cobertura = useDeparaCobertura(dias);

  return (
    <Card data-testid="cobertura-panel">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Gauge className="h-5 w-5" aria-hidden />
            Cobertura do de-para de categoria
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Quanto dos produtos novos de cada fornecedor já chega na subcategoria final, e quais
            códigos de categoria do fornecedor ainda não têm destino.
          </p>
        </div>
        <Select value={String(dias)} onValueChange={(v) => setDias(Number(v))}>
          <SelectTrigger className="w-40" data-testid="cobertura-periodo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEPARA_PERIODOS.map((p) => (
              <SelectItem key={p} value={String(p)}>
                Últimos {p} dias
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {cobertura.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="cobertura-loading">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : cobertura.error ? (
          <div data-testid="cobertura-error">
            <p className="font-medium">Não foi possível carregar a cobertura do de-para.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {cobertura.error instanceof Error ? cobertura.error.message : 'Erro desconhecido.'}
            </p>
            <Button
              className="mt-3"
              size="sm"
              onClick={() => {
                void cobertura.refetch();
              }}
            >
              Tentar de novo
            </Button>
          </div>
        ) : (cobertura.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="cobertura-empty">
            Nenhum produto novo, nenhum produto parado em categoria-mãe e nenhum código sem
            mapeamento nos últimos {dias} dias.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(cobertura.data ?? []).map((row) => (
              <FornecedorCard key={row.supplierId} row={row} dias={dias} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
