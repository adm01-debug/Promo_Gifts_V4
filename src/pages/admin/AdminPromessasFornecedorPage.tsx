/**
 * /admin/promessas-fornecedor — a data de reposição que o fornecedor anuncia
 * vale algo?
 *
 * `/reposicao` mostra a data atual. Esta tela mostra o histórico dela: quantas
 * vezes foi remarcada e quais itens não têm saída enquanto a reposição não
 * chega. Só leitura.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';

import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useSupplierPromises } from '@/hooks/products/useSupplierPromises';

function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

function dia(iso: string | null): string {
  if (!iso) return '—';
  const [ano, mes, d] = iso.slice(0, 10).split('-');
  return ano && mes && d ? `${d}/${mes}/${ano}` : '—';
}

function dataHora(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}

function Kpi({
  label,
  value,
  hint,
  destaque,
}: {
  label: string;
  value: string;
  hint?: string;
  destaque?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p
          className={
            destaque
              ? 'mt-1 font-display text-2xl font-bold text-destructive'
              : 'mt-1 font-display text-2xl font-bold'
          }
        >
          {value}
        </p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminPromessasFornecedorPage() {
  const [busca, setBusca] = useState('');
  const { data, isLoading, isError, error } = useSupplierPromises();

  const termo = busca.trim().toLowerCase();

  const linhas = useMemo(() => {
    const todas = data?.promessas ?? [];
    if (termo === '') return todas;
    return todas.filter((p) =>
      [p.produto, p.variante, p.fornecedor].some((v) => (v ?? '').toLowerCase().includes(termo)),
    );
  }, [data?.promessas, termo]);

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Promessas de reposição do fornecedor" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-promessas-fornecedor"
        >
          <CalendarClock className="h-6 w-6" aria-hidden />
          Promessas de reposição do fornecedor
        </h1>
        <p className="text-sm text-muted-foreground">
          A tela de reposição mostra a data que o fornecedor anuncia hoje. Esta mostra o histórico
          dessa data: quantas vezes ele já a remarcou e quais produtos ficam sem ter o que vender
          enquanto a reposição não chega. Serve para decidir entre esperar e comprar de outro.
        </p>
      </header>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="promessas-loading">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <Card>
          <CardContent className="p-4 text-sm text-destructive" data-testid="promessas-erro">
            Não foi possível carregar os dados de reposição:{' '}
            {error instanceof Error ? error.message : 'erro desconhecido'}
          </CardContent>
        </Card>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Prometidas para os próximos 14 dias"
              value={inteiro(data.abertasNaJanela)}
              hint={`${inteiro(data.produtosEnvolvidos)} produtos${
                data.atrasadas > 0 ? ` · ${inteiro(data.atrasadas)} já venceram` : ''
              }`}
            />
            <Kpi
              label="Sem estoque aqui nem no fornecedor"
              value={inteiro(data.semSaida)}
              hint="não há o que vender até a reposição chegar"
              destaque={data.semSaida > 0}
            />
            <Kpi
              label="Já tiveram a data remarcada"
              value={`${inteiro(data.jaRemarcadas)} de ${inteiro(data.abertasNaJanela)}`}
              hint={`média de ${data.mediaRemarcacoes.toFixed(1)} remarcações · pior caso ${inteiro(
                data.piorCasoRemarcacoes,
              )}`}
              destaque={data.jaRemarcadas > 0 && data.jaRemarcadas === data.abertasNaJanela}
            />
            <Kpi
              label="Prometidas para depois de 30 dias"
              value={inteiro(data.abertasDepoisDe30Dias)}
              hint={`${inteiro(data.abertasAte30Dias)} dentro de 30 dias`}
            />
          </div>

          <Card>
            <CardContent className="p-4 text-sm text-muted-foreground" data-testid="promessas-base">
              De {inteiro(data.anunciosTotal)} datas que o fornecedor já anunciou,{' '}
              <strong>
                {inteiro(data.anunciosTrocados)} foram trocadas por uma data nova antes de vencer
              </strong>
              .{' '}
              {data.primeiraPromessaMaisAntiga && (
                <>
                  Entre os itens ainda em aberto, a promessa mais antiga era para{' '}
                  {dia(data.primeiraPromessaMaisAntiga)}.{' '}
                </>
              )}
              Última sincronização com o fornecedor: {dataHora(data.ultimaSincronizacao)}.
              {data.truncado && ' Volume acima do teto de leitura: os números estão parciais.'}
            </CardContent>
          </Card>

          <Card>
            <CardContent
              className="p-4 text-sm text-muted-foreground"
              data-testid="promessas-aviso-cumprimento"
            >
              <strong>Esta tela não mostra taxa de cumprimento, de propósito.</strong> O banco
              considera a promessa atendida quando o estoque do item sobe em qualquer momento dentro
              de 15 dias, para mais ou para menos, em volta da data prometida. Por isso{' '}
              {inteiro(data.chegadasCreditadasAntesDaData)} das {inteiro(data.chegadasRegistradas)}{' '}
              chegadas registradas foram creditadas <em>antes</em> da data prometida. O número
              existe no banco, mas mede movimentação de estoque, não a palavra do fornecedor.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base">
                Reposições em aberto ({inteiro(linhas.length)})
              </CardTitle>
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por produto, variação ou fornecedor"
                className="sm:max-w-xs"
                aria-label="Buscar promessa de reposição"
              />
            </CardHeader>
            <CardContent className="p-0">
              {linhas.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground" data-testid="promessas-vazio">
                  {data.abertasNaJanela === 0
                    ? 'Nenhuma reposição prometida para esta janela.'
                    : 'Nenhuma reposição encontrada com esse termo.'}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Variação</TableHead>
                      <TableHead>Prometida para</TableHead>
                      <TableHead>Primeiro prometeram</TableHead>
                      <TableHead className="text-right">Remarcada</TableHead>
                      <TableHead className="text-right">Qtd. anunciada</TableHead>
                      <TableHead className="text-right">No fornecedor</TableHead>
                      <TableHead className="text-right">Nosso estoque</TableHead>
                      <TableHead className="text-right">Abrir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhas.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="max-w-[20rem] truncate">
                          {p.produto ?? '—'}
                          {p.semSaida && (
                            <Badge variant="destructive" className="ml-2">
                              Sem saída
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[16rem] truncate">
                          {p.variante ?? '—'}
                        </TableCell>
                        <TableCell>
                          {dia(p.prometidaPara)}
                          {p.atrasada && (
                            <Badge variant="outline" className="ml-2">
                              Venceu
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{dia(p.primeiraPrometida)}</TableCell>
                        <TableCell className="text-right">
                          {p.remarcacoes > 0 ? `${inteiro(p.remarcacoes)}×` : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          {inteiro(p.quantidadeAnunciada)}
                        </TableCell>
                        <TableCell className="text-right">
                          {p.estoqueFornecedor === null ? '—' : inteiro(p.estoqueFornecedor)}
                        </TableCell>
                        <TableCell className="text-right">
                          {p.estoqueProprio === null ? '—' : inteiro(p.estoqueProprio)}
                        </TableCell>
                        <TableCell className="text-right">
                          {p.produtoId ? (
                            <Button asChild size="sm" variant="outline">
                              <Link to={`/admin/cadastros/produto/${p.produtoId}`}>Cadastro</Link>
                            </Button>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
