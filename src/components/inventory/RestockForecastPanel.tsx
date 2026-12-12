/**
 * RestockForecastPanel — tela da previsão de reposição por variante.
 *
 * Fecha o buraco entre o backend e a UI: `public.vw_product_availability`
 * entrega estoque atual + as três próximas remessas (quantidade e data) de
 * cada variante e não tinha nenhum consumidor no `src/`. Montado em
 * `/estoque` (StockDashboardPage).
 *
 * O painel responde duas perguntas de venda: "o que está zerado e NÃO volta"
 * (ruptura sem previsão) e "o que está zerado mas volta — e quando".
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, PackageCheck, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useRestockForecast, type RestockForecastRow } from '@/hooks/stock/useRestockForecast';

export type JanelaChegada = 'ate7' | 'ate30' | 'ate90' | 'depois' | 'sem_data' | 'vencida';

export const JANELA_LABELS: Record<JanelaChegada, string> = {
  vencida: 'data vencida',
  ate7: 'até 7 dias',
  ate30: '8 a 30 dias',
  ate90: '31 a 90 dias',
  depois: 'mais de 90 dias',
  sem_data: 'sem data',
};

const JANELA_ORDER: JanelaChegada[] = ['vencida', 'ate7', 'ate30', 'ate90', 'depois', 'sem_data'];

const JANELA_CLASS: Record<JanelaChegada, string> = {
  vencida: 'border-destructive/40 bg-destructive/10 text-destructive',
  ate7: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  ate30: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  ate90: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  depois: 'border-muted-foreground/30 bg-muted text-muted-foreground',
  sem_data: 'border-muted-foreground/30 bg-muted text-muted-foreground',
};

/** Dias corridos entre `hoje` e a data da remessa. Negativo = data já passou. */
export function diasAte(dataISO: string | null, hoje: string): number | null {
  if (!dataISO) return null;
  const alvo = Date.parse(`${dataISO.slice(0, 10)}T00:00:00Z`);
  const base = Date.parse(`${hoje.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(alvo) || Number.isNaN(base)) return null;
  return Math.round((alvo - base) / 86_400_000);
}

export function classificarJanela(dataISO: string | null, hoje: string): JanelaChegada {
  const dias = diasAte(dataISO, hoje);
  if (dias === null) return 'sem_data';
  if (dias < 0) return 'vencida';
  if (dias <= 7) return 'ate7';
  if (dias <= 30) return 'ate30';
  if (dias <= 90) return 'ate90';
  return 'depois';
}

export interface ReposicaoResumo {
  /** Quantidade total prevista na primeira remessa das variantes zeradas. */
  quantidadePrevista: number;
  /** Quantas variantes caem em cada janela de chegada. */
  janelas: Record<JanelaChegada, number>;
  /** Data mais próxima entre as primeiras remessas. */
  proximaData: string | null;
}

export function resumirReposicao(rows: RestockForecastRow[], hoje: string): ReposicaoResumo {
  const janelas: Record<JanelaChegada, number> = {
    vencida: 0,
    ate7: 0,
    ate30: 0,
    ate90: 0,
    depois: 0,
    sem_data: 0,
  };
  let quantidadePrevista = 0;
  let proximaData: string | null = null;

  for (const row of rows) {
    janelas[classificarJanela(row.next_date_1, hoje)] += 1;
    quantidadePrevista += row.next_quantity_1 ?? 0;
    if (row.next_date_1 && (proximaData === null || row.next_date_1 < proximaData)) {
      proximaData = row.next_date_1;
    }
  }

  return { quantidadePrevista, janelas, proximaData };
}

function formatarData(dataISO: string | null): string {
  if (!dataISO) return '—';
  const [ano, mes, dia] = dataISO.slice(0, 10).split('-');
  if (!ano || !mes || !dia) return '—';
  return `${dia}/${mes}/${ano}`;
}

function formatarQuantidade(valor: number | null): string {
  if (valor === null || valor === undefined) return '—';
  return valor.toLocaleString('pt-BR');
}

function hojeISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function RestockForecastPanel() {
  const [search, setSearch] = useState('');
  const [janelas, setJanelas] = useState<JanelaChegada[]>([]);
  const {
    rows,
    emEstoque,
    zeradasSemPrevisao,
    zeradasComReposicao,
    emEstoqueComReposicao,
    isLoading,
    error,
    refetch,
    truncada,
  } = useRestockForecast();

  const hoje = useMemo(() => hojeISO(), []);
  const resumo = useMemo(() => resumirReposicao(rows, hoje), [rows, hoje]);

  const visiveis = useMemo(() => {
    const termo = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (janelas.length > 0 && !janelas.includes(classificarJanela(row.next_date_1, hoje))) {
        return false;
      }
      if (!termo) return true;
      return (row.sku ?? '').toLowerCase().includes(termo);
    });
  }, [rows, search, janelas, hoje]);

  const totalVariantes = emEstoque + zeradasSemPrevisao + zeradasComReposicao;
  const pctSemPrevisao =
    totalVariantes === 0 ? 0 : Math.round((zeradasSemPrevisao / totalVariantes) * 1000) / 10;
  const ultimaSync = rows.find((row) => row.last_sync_at)?.last_sync_at ?? null;

  function toggleJanela(janela: JanelaChegada) {
    setJanelas((atual) =>
      atual.includes(janela) ? atual.filter((item) => item !== janela) : [...atual, janela],
    );
  }

  return (
    <Card data-testid="restock-forecast-panel">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <CalendarClock className="h-4 w-4 text-muted-foreground" />
          Disponibilidade e previsão de reposição
          <span className="text-[11px] font-normal text-muted-foreground">
            estoque atual e as próximas remessas de cada variante
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Não foi possível carregar a disponibilidade: {error.message}
            </span>
            <Button size="sm" variant="outline" onClick={refetch} data-testid="restock-retry">
              <RefreshCw className="mr-1 h-3 w-3" /> Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" data-testid="restock-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : totalVariantes === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="restock-empty">
            Nenhuma variante com disponibilidade sincronizada. A carga de estoque do fornecedor é
            atualizada por rotina agendada.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border bg-muted/40 p-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Com estoque
                </p>
                <p className="font-mono text-sm" data-testid="restock-em-estoque">
                  {emEstoque.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2">
                <p className="text-[10px] uppercase tracking-wide text-destructive">
                  Zeradas sem previsão
                </p>
                <p
                  className="font-mono text-sm text-destructive"
                  data-testid="restock-sem-previsao"
                >
                  {zeradasSemPrevisao.toLocaleString('pt-BR')} (
                  {pctSemPrevisao.toLocaleString('pt-BR')}
                  %)
                </p>
              </div>
              <div className="rounded-lg border bg-muted/40 p-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Zeradas com reposição
                </p>
                <p className="font-mono text-sm" data-testid="restock-com-reposicao">
                  {zeradasComReposicao.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/40 p-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Remessa a caminho
                </p>
                <p className="font-mono text-sm" data-testid="restock-em-estoque-com-reposicao">
                  {emEstoqueComReposicao.toLocaleString('pt-BR')}
                </p>
              </div>
            </div>

            {zeradasSemPrevisao > 0 && (
              <p
                className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
                data-testid="restock-alerta-sem-previsao"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {zeradasSemPrevisao.toLocaleString('pt-BR')} variantes estão zeradas e sem nenhuma
                remessa programada — não há data para voltar a vender.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <PackageCheck className="h-3 w-3" />
                {formatarQuantidade(resumo.quantidadePrevista)} un. previstas na próxima remessa
              </span>
              {resumo.proximaData && (
                <span data-testid="restock-proxima-data">
                  primeira chegada em {formatarData(resumo.proximaData)}
                </span>
              )}
              {JANELA_ORDER.filter((janela) => resumo.janelas[janela] > 0).map((janela) => (
                <button
                  key={janela}
                  type="button"
                  onClick={() => toggleJanela(janela)}
                  aria-pressed={janelas.includes(janela)}
                  className={`rounded-full border px-2 py-0.5 transition-opacity hover:opacity-80 ${
                    janelas.includes(janela) ? JANELA_CLASS[janela] : 'border-border/60'
                  }`}
                >
                  {JANELA_LABELS[janela]}: {resumo.janelas[janela]}
                </button>
              ))}
              {ultimaSync && (
                <span className="ml-auto" data-testid="restock-sync">
                  sincronizado em {formatarData(ultimaSync.slice(0, 10))}
                </span>
              )}
            </div>

            {truncada && (
              <p
                className="text-[11px] text-amber-600 dark:text-amber-400"
                data-testid="restock-truncada"
              >
                Lista cortada no limite de carga — refine o filtro para ver o restante.
              </p>
            )}

            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filtrar por SKU…"
              className="h-8 text-xs"
              aria-label="Filtrar reposição por SKU"
              data-testid="restock-busca"
            />

            {visiveis.length === 0 ? (
              <p className="text-xs text-muted-foreground" data-testid="restock-sem-resultado">
                Nenhuma variante zerada bate com esse filtro.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table
                  className="w-full text-xs"
                  aria-label="Variantes zeradas com reposição programada"
                  data-testid="restock-rows"
                >
                  <thead className="text-left text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="py-1 pr-3 font-medium">
                        SKU
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        1ª remessa
                      </th>
                      <th scope="col" className="py-1 pr-3 font-medium">
                        Chega em
                      </th>
                      <th scope="col" className="py-1 pr-3 font-medium">
                        Janela
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        2ª remessa
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        3ª remessa
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((row) => {
                      const janela = classificarJanela(row.next_date_1, hoje);
                      const dias = diasAte(row.next_date_1, hoje);
                      return (
                        <tr
                          key={row.variant_id}
                          className="border-b border-border/40 last:border-0"
                        >
                          <td className="py-1 pr-3 font-mono">{row.sku ?? '—'}</td>
                          <td className="py-1 pr-3 text-right font-mono">
                            {formatarQuantidade(row.next_quantity_1)}
                          </td>
                          <td className="py-1 pr-3">
                            {formatarData(row.next_date_1)}
                            {dias !== null && dias >= 0 && (
                              <span className="ml-1 text-muted-foreground">({dias}d)</span>
                            )}
                          </td>
                          <td className="py-1 pr-3">
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${JANELA_CLASS[janela]}`}
                            >
                              {JANELA_LABELS[janela]}
                            </Badge>
                          </td>
                          <td className="py-1 pr-3 text-right font-mono text-muted-foreground">
                            {row.next_date_2
                              ? `${formatarQuantidade(row.next_quantity_2)} · ${formatarData(row.next_date_2)}`
                              : '—'}
                          </td>
                          <td className="py-1 pr-3 text-right font-mono text-muted-foreground">
                            {row.next_date_3
                              ? `${formatarQuantidade(row.next_quantity_3)} · ${formatarData(row.next_date_3)}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
