/**
 * FunilProdutosCard — funil de produtos Bronze -> Prata -> Ouro por fornecedor em /admin/status
 * (fn_dev_funil_produtos): quantos produtos há em cada estágio e em qual deles mais se perde.
 */
import { Link } from 'react-router-dom';
import { AlertTriangle, Filter, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useFunilProdutos } from '@/hooks/admin/useFunilProdutos';
import {
  FUNIL_LISTA_POR_ETAPA,
  larguraEtapa,
  type FunilFornecedor,
  type FunilEtapa,
} from '@/lib/ops/funil-produtos';
import { cn } from '@/lib/utils';

const nf = new Intl.NumberFormat('pt-BR');

function EtapaLinha({
  etapa,
  bronze,
  trava,
}: {
  etapa: FunilEtapa;
  bronze: number;
  trava: boolean;
}) {
  const lista = FUNIL_LISTA_POR_ETAPA[etapa.chave];
  return (
    <div className="grid grid-cols-[10rem_1fr_9rem] items-center gap-3 text-sm">
      <span className={cn('truncate', trava && 'font-semibold text-destructive')}>
        {etapa.rotulo}
      </span>
      <div className="h-3 rounded-full bg-muted" aria-hidden>
        <div
          className={cn('h-3 rounded-full', trava ? 'bg-destructive' : 'bg-primary')}
          style={{ width: `${larguraEtapa(etapa.total, bronze)}%` }}
        />
      </div>
      <span className="text-right tabular-nums">
        {nf.format(etapa.total)}
        {etapa.perda > 0 && (
          <span
            className={cn('ml-2 text-xs', trava ? 'text-destructive' : 'text-muted-foreground')}
          >
            −{nf.format(etapa.perda)}
          </span>
        )}
        {lista && etapa.perda > 0 && (
          <Link to={lista} className="ml-2 text-xs text-primary underline">
            ver lista
          </Link>
        )}
      </span>
    </div>
  );
}

function FornecedorFunil({ fornecedor }: { fornecedor: FunilFornecedor }) {
  const bronze = fornecedor.etapas.find((etapa) => etapa.chave === 'bronze')?.total ?? 0;
  const { trava } = fornecedor;
  return (
    <section className="space-y-2" aria-label={`Funil ${fornecedor.nome}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-medium">{fornecedor.nome}</h4>
        <span className="text-xs text-muted-foreground">
          {nf.format(fornecedor.linhasBronze)} linhas brutas
          {fornecedor.linhasBronzeSemProduto > 0 &&
            ` · ${nf.format(fornecedor.linhasBronzeSemProduto)} sem produto na Prata`}
        </span>
      </div>
      {fornecedor.etapas.map((etapa) => (
        <EtapaLinha
          key={etapa.chave}
          etapa={etapa}
          bronze={bronze}
          trava={trava?.chave === etapa.chave}
        />
      ))}
      <p className="text-xs text-muted-foreground">
        {trava ? (
          <>
            Onde mais trava: <Badge variant="destructive">{trava.rotulo}</Badge> −
            {nf.format(trava.perda)} produtos
          </>
        ) : (
          'Nenhuma perda entre os estágios.'
        )}
      </p>
    </section>
  );
}

export function FunilProdutosCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useFunilProdutos();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Filter className="h-5 w-5" />
            Funil de produtos por fornecedor (Bronze → Prata → Ouro)
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading && (
          <div className="space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}
        {isError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Falha ao ler o funil de produtos:{' '}
            {error instanceof Error ? error.message : 'erro desconhecido'}
          </div>
        )}
        {data?.fornecedores.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum fornecedor com produtos no Bronze.</p>
        )}
        {data?.fornecedores.map((fornecedor) => (
          <FornecedorFunil key={fornecedor.supplierId} fornecedor={fornecedor} />
        ))}
      </CardContent>
    </Card>
  );
}
