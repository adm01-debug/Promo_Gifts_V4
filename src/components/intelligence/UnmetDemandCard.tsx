/**
 * UnmetDemandCard — Demanda Reprimida.
 *
 * Top termos buscados que retornaram 0 resultados. A fonte e a RPC
 * `fn_get_repressed_demand` (SECURITY DEFINER, EXECUTE para `authenticated`,
 * negado para `anon`), que agrega no banco e ainda cruza cada termo com o
 * catalogo — por fulltext e por SKU exato. Esse cruzamento separa dois casos
 * que antes apareciam como um só:
 *
 *  - `false_zero`: o produto EXISTE no catalogo e a busca do site nao achou.
 *    E venda perdida por falha de busca, nao falta de produto.
 *  - `true_gap`: nao existe produto para o termo. E oportunidade de cadastro
 *    ou compra.
 *
 * A versao anterior deste card baixava 500 linhas de `search_analytics` e
 * agregava no navegador, e rotulava cada termo como "sem produtos
 * cadastrados" — errado para os `false_zero`.
 */
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Search, Plus, SearchX } from 'lucide-react';

type Diagnostico = 'false_zero' | 'true_gap';

interface UnmetDemandItem {
  term: string;
  searchCount: number;
  totalSearches: number;
  pctZero: number;
  catalogMatches: number;
  diagnosis: Diagnostico;
}

interface UnmetDemandCardProps {
  days: number;
}

function isRec(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function num(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string') {
    const n = Number(valor);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function str(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

/** Converte um item do jsonb da RPC no formato da lista. */
function parseItem(bruto: unknown): UnmetDemandItem | null {
  if (!isRec(bruto)) return null;
  const term = str(bruto.term).trim();
  if (term.length === 0) return null;
  const fulltext = num(bruto.db_fulltext_results);
  const sku = num(bruto.db_sku_results);
  return {
    term,
    searchCount: num(bruto.zero_result_searches),
    totalSearches: num(bruto.searches),
    pctZero: num(bruto.pct_zero),
    catalogMatches: fulltext + sku,
    diagnosis: str(bruto.diagnosis) === 'false_zero' ? 'false_zero' : 'true_gap',
  };
}

export function UnmetDemandCard({ days }: UnmetDemandCardProps) {
  const navigate = useNavigate();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['unmet-demand', days],
    staleTime: 1000 * 60 * 5,
    retry: 1,
    queryFn: async (): Promise<UnmetDemandItem[]> => {
      const { isDemoMode, MOCK_UNMET_DEMAND } = await import('@/pages/trends/trends-mock');
      if (isDemoMode()) {
        return MOCK_UNMET_DEMAND.map((d) => ({
          term: d.term,
          searchCount: d.count,
          totalSearches: d.count,
          pctZero: 100,
          catalogMatches: 0,
          diagnosis: 'true_gap',
        }));
      }

      const { data: payload, error } = await supabase.rpc('fn_get_repressed_demand', {
        p_days: days,
        p_limit: 10,
      });
      if (error) throw error;

      const erroRpc = isRec(payload) ? str(payload.error) : '';
      if (erroRpc.length > 0) {
        throw new Error('A consulta de demanda reprimida nao pode ser concluida.');
      }

      const itens = isRec(payload) && Array.isArray(payload.items) ? payload.items : [];
      return itens
        .map(parseItem)
        .filter((item): item is UnmetDemandItem => item !== null)
        .sort((a, b) => b.searchCount - a.searchCount);
    },
  });

  const totalLostSearches = data?.reduce((s, item) => s + item.searchCount, 0) ?? 0;
  const falsosZero = data?.filter((item) => item.diagnosis === 'false_zero').length ?? 0;

  return (
    <Card className="overflow-hidden border-warning/30">
      <CardHeader className="bg-warning/5 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-warning/20">
                <AlertTriangle className="h-3.5 w-3.5 text-warning" />
              </div>
              Demanda Reprimida
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs">
              Buscas sem resultado · oportunidades perdidas em {days} dias
            </CardDescription>
          </div>
          {totalLostSearches > 0 && (
            <Badge variant="outline" className="border-warning/30 bg-warning/10 text-warning">
              {totalLostSearches} buscas perdidas
            </Badge>
          )}
        </div>
        {falsosZero > 0 && (
          <p
            className="mt-2 rounded-md bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive"
            data-testid="demanda-reprimida-aviso-busca"
          >
            {falsosZero === 1
              ? '1 termo tem produto no catálogo e a busca do site não achou'
              : `${falsosZero} termos têm produto no catálogo e a busca do site não achou`}{' '}
            — é venda perdida por falha de busca, não falta de produto.
          </p>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-3" data-testid="demanda-reprimida-loading">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : isError ? (
          <div
            className="flex flex-col items-center py-10 text-muted-foreground"
            data-testid="demanda-reprimida-error"
          >
            <SearchX className="mb-2 h-8 w-8 opacity-30" />
            <p className="text-xs">Não foi possível carregar a demanda reprimida.</p>
          </div>
        ) : !data?.length ? (
          <div className="flex flex-col items-center py-10 text-muted-foreground">
            <Search className="mb-2 h-8 w-8 opacity-30" />
            <p className="text-xs">Nenhuma busca sem resultado registrada 🎉</p>
            <p className="mt-1 text-[10px] opacity-70">Seu catálogo está cobrindo a demanda</p>
          </div>
        ) : (
          <div className="divide-y divide-border" data-testid="demanda-reprimida-lista">
            {data.map((item, index) => (
              <div
                key={item.term}
                className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/30"
                data-testid="demanda-reprimida-linha"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warning/15 text-[10px] font-bold text-warning">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">"{item.term}"</p>
                  <p className="text-[10px] text-muted-foreground">
                    {item.searchCount} de {item.totalSearches} buscas sem resultado
                    {item.diagnosis === 'false_zero'
                      ? ` · ${item.catalogMatches} produto(s) no catálogo`
                      : ' · nenhum produto no catálogo'}
                  </p>
                </div>
                <Badge
                  variant={item.diagnosis === 'false_zero' ? 'destructive' : 'outline'}
                  className="shrink-0 text-[10px]"
                >
                  {item.diagnosis === 'false_zero' ? 'busca falhando' : 'cadastrar'}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 gap-1 text-[10px]"
                  onClick={() => navigate(`/produtos?search=${encodeURIComponent(item.term)}`)}
                  aria-label={`Pesquisar ${item.term} no catálogo`}
                >
                  <Plus className="h-3 w-3" />
                  Verificar
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
