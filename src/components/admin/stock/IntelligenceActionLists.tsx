/**
 * Listas de ação para Compras, de `mv_product_intelligence`: produtos quentes, parados e
 * oportunidades de negociar desconto. Sem preço nem custo, só giro e estoque.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { dbInvoke } from '@/lib/db/postgrest';

const LISTAS = {
  quentes: {
    nome: 'Quentes',
    filtro: 'is_hot_product',
    ordem: 'total_depleted_30d',
    ajuda: 'Saindo muito: garantir reposição.',
  },
  parados: {
    nome: 'Parados',
    filtro: 'is_stagnant',
    ordem: 'total_current_stock',
    ajuda: 'Estoque sem giro: rever antes de repor.',
  },
  oportunidades: {
    nome: 'Oportunidades de desconto',
    filtro: 'is_negotiation_opportunity',
    ordem: 'total_current_stock',
    ajuda: 'Fornecedor com estoque sobrando: bom momento para negociar.',
  },
} as const;

type ListaId = keyof typeof LISTAS;

const ehLista = (valor: string): valor is ListaId => Object.hasOwn(LISTAS, valor);

const LIMITE = 50;

interface Indicador {
  product_id: string;
  total_current_stock: number | null;
  total_depleted_30d: number | null;
}

interface Produto {
  id: string;
  name: string;
  sku: string | null;
}

async function lerLista(id: ListaId) {
  const lista = LISTAS[id];
  const { records, count } = await dbInvoke<Indicador>({
    table: 'mv_product_intelligence',
    operation: 'select',
    select: 'product_id,total_current_stock,total_depleted_30d',
    filters: { [lista.filtro]: true },
    orderBy: { column: lista.ordem, ascending: false, nullsFirst: false },
    secondaryOrderBy: { column: 'product_id', ascending: true },
    limit: LIMITE,
    countMode: 'exact',
  });
  const ids = records.map((r) => r.product_id);
  const produtos = ids.length
    ? (
        await dbInvoke<Produto>({
          table: 'products',
          operation: 'select',
          select: 'id,name,sku',
          filters: { id: ids },
          limit: LIMITE,
        })
      ).records
    : [];
  const porId = new Map(produtos.map((p) => [p.id, p]));
  return {
    total: count ?? records.length,
    // Produto inativo não vem do catálogo público: fica fora da lista.
    linhas: records.flatMap((r) => {
      const produto = porId.get(r.product_id);
      return produto ? [{ ...r, ...produto }] : [];
    }),
  };
}

const numero = (valor: number | null) => (valor ?? 0).toLocaleString('pt-BR');

export function IntelligenceActionLists() {
  const [aba, setAba] = useState<ListaId>('quentes');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['intelligence-action-list', aba],
    queryFn: () => lerLista(aba),
    staleTime: 5 * 60_000,
  });

  return (
    <Card data-testid="intelligence-action-lists">
      <CardHeader className="space-y-2 pb-3">
        <CardTitle className="text-base">Produtos para agir</CardTitle>
        <Tabs
          value={aba}
          onValueChange={(v) => {
            if (ehLista(v)) setAba(v);
          }}
        >
          <TabsList>
            {Object.entries(LISTAS).map(([id, lista]) => (
              <TabsTrigger key={id} value={id}>
                {lista.nome}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <p className="text-xs text-muted-foreground">{LISTAS[aba].ajuda}</p>
      </CardHeader>
      <CardContent className="text-sm">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <span className="text-destructive">Não foi possível carregar a lista.</span>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : !data || data.linhas.length === 0 ? (
          <p className="text-muted-foreground">Nenhum produto nesta lista.</p>
        ) : (
          <>
            <p className="pb-2 text-xs text-muted-foreground">
              {data.linhas.length} de {numero(data.total)}
            </p>
            <table className="w-full">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Produto</th>
                  <th className="py-2 text-right">Estoque</th>
                  <th className="py-2 text-right">Saída em 30 dias</th>
                </tr>
              </thead>
              <tbody>
                {data.linhas.map((linha) => (
                  <tr key={linha.product_id} className="border-b last:border-0">
                    <td className="py-2">
                      <Link to={`/produto/${linha.product_id}`} className="hover:underline">
                        {linha.name}
                      </Link>
                      {linha.sku && (
                        <span className="ml-2 text-xs text-muted-foreground">{linha.sku}</span>
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {numero(linha.total_current_stock)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {numero(linha.total_depleted_30d)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  );
}
