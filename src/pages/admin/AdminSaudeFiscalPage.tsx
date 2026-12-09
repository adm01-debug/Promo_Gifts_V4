/**
 * /admin/saude-fiscal — o que falta no cadastro fiscal para o produto faturar.
 *
 * Lê `public.product_fiscal` e `public.ncm_codes`, que o banco já mantinha e
 * nenhuma tela consumia. Não escreve nada: a correção é feita no formulário de
 * produto que já existe, e o trigger replica para a tabela fiscal.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt } from 'lucide-react';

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
import { useFiscalHealth } from '@/hooks/products/useFiscalHealth';

function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

function dia(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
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

export default function AdminSaudeFiscalPage() {
  const [busca, setBusca] = useState('');
  const { data, isLoading, isError, error } = useFiscalHealth();

  const termo = busca.trim().toLowerCase();

  const semCodigo = useMemo(() => {
    const linhas = data?.semCodigo ?? [];
    if (termo === '') return linhas;
    return linhas.filter((p) =>
      [p.nome, p.skuPromo, p.fornecedor].some((v) => (v ?? '').toLowerCase().includes(termo)),
    );
  }, [data?.semCodigo, termo]);

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Saúde fiscal do catálogo" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-saude-fiscal"
        >
          <Receipt className="h-6 w-6" aria-hidden />
          Saúde fiscal do catálogo
        </h1>
        <p className="text-sm text-muted-foreground">
          Quais produtos não têm código fiscal e por isso não podem ser faturados, quais têm código
          que não existe na nossa tabela de referência, e onde falta alíquota de imposto. A correção
          é feita no cadastro do produto — esta tela só mostra a fila.
        </p>
      </header>

      {isLoading && (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          data-testid="saude-fiscal-loading"
        >
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <Card>
          <CardContent className="p-4 text-sm text-destructive" data-testid="saude-fiscal-erro">
            Não foi possível carregar a saúde fiscal:{' '}
            {error instanceof Error ? error.message : 'erro desconhecido'}
          </CardContent>
        </Card>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Sem código fiscal"
              value={inteiro(data.semCodigoTotal)}
              hint={`${inteiro(data.semCodigoAtivos)} estão à venda`}
              destaque={data.semCodigoTotal > 0}
            />
            <Kpi
              label="Estoque travado"
              value={inteiro(data.estoqueParado)}
              hint="peças em produtos que não faturam"
              destaque={data.estoqueParado > 0}
            />
            <Kpi
              label="Código fora da referência"
              value={inteiro(data.foraDaReferenciaTotal)}
              hint={`${inteiro(data.codigosDistintosFora)} códigos diferentes`}
            />
            <Kpi
              label="Sem alíquota de imposto"
              value={inteiro(data.semAliquota)}
              hint="código válido, referência sem alíquota"
            />
          </div>

          <Card>
            <CardContent
              className="p-4 text-sm text-muted-foreground"
              data-testid="saude-fiscal-base"
            >
              Base: {inteiro(data.linhasFiscais)} lançamentos fiscais sobre{' '}
              {inteiro(data.produtosTotal)} produtos, e {inteiro(data.referenciaTotal)} códigos na
              tabela de referência —{' '}
              <strong>
                última atualização da referência em {dia(data.referenciaAtualizadaEm)}
              </strong>
              , com {inteiro(data.referenciaSemAliquota)} códigos sem alíquota cadastrada. Por isso
              a coluna de imposto serve para apontar lacuna, não para calcular tributo.
              {data.camposVazios.length > 0 &&
                ` Não há nenhum valor cadastrado em: ${data.camposVazios.join(', ')}.`}
              {data.truncado && ' Volume acima do teto de leitura: os números estão parciais.'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base">
                Produtos sem código fiscal ({inteiro(semCodigo.length)})
              </CardTitle>
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por produto, código ou fornecedor"
                className="sm:max-w-xs"
                aria-label="Buscar produto sem código fiscal"
              />
            </CardHeader>
            <CardContent className="p-0">
              {semCodigo.length === 0 ? (
                <p
                  className="p-4 text-sm text-muted-foreground"
                  data-testid="saude-fiscal-sem-fila"
                >
                  {data.semCodigoTotal === 0
                    ? 'Nenhum produto sem código fiscal. Nada travando faturamento.'
                    : 'Nenhum produto encontrado com esse termo.'}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Código</TableHead>
                      <TableHead>Fornecedor</TableHead>
                      <TableHead className="text-right">Estoque</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead className="text-right">Corrigir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {semCodigo.map((p) => (
                      <TableRow key={p.productId}>
                        <TableCell className="max-w-[24rem] truncate">{p.nome ?? '—'}</TableCell>
                        <TableCell>{p.skuPromo ?? '—'}</TableCell>
                        <TableCell className="max-w-[14rem] truncate">
                          {p.fornecedor ?? '—'}
                        </TableCell>
                        <TableCell className="text-right">{inteiro(p.estoque)}</TableCell>
                        <TableCell>
                          <Badge variant={p.ativo ? 'destructive' : 'secondary'}>
                            {p.ativo ? 'À venda' : 'Fora do ar'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link to={`/admin/cadastros/produto/${p.productId}`}>
                              Abrir cadastro
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Código fiscal que não existe na referência ({inteiro(data.foraDaReferencia.length)})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {data.foraDaReferencia.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  Todos os códigos fiscais lançados existem na tabela de referência.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Código</TableHead>
                      <TableHead>Digitado</TableHead>
                      <TableHead className="text-right">Corrigir</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.foraDaReferencia.map((f) => (
                      <TableRow key={`${f.productId}-${f.codigoDigitado}`}>
                        <TableCell className="max-w-[24rem] truncate">{f.nome ?? '—'}</TableCell>
                        <TableCell>{f.skuPromo ?? '—'}</TableCell>
                        <TableCell className="font-mono">{f.codigoDigitado || '—'}</TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link to={`/admin/cadastros/produto/${f.productId}`}>
                              Abrir cadastro
                            </Link>
                          </Button>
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
