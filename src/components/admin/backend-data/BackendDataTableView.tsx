import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useDebounce } from '@/hooks/common/useDebounce';
import {
  escolherOrdenacao,
  useBackendTableColumns,
  useBackendTableRows,
  type LinhaTabela,
} from '@/hooks/admin/useBackendTable';
import { formatarCelula, linhasParaCsv } from '@/lib/backend-data/format';
import type { BackendDataTable } from '@/lib/backend-data/types';

import { BackendRowSheet } from './BackendRowSheet';

const POR_PAGINA = 25;
const COLUNAS_NA_GRADE = 8;

export function BackendDataTableView({ config }: { config: BackendDataTable }) {
  const [pagina, setPagina] = useState(1);
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<{ coluna: string | null; decrescente: boolean } | null>(null);
  const [aberta, setAberta] = useState<LinhaTabela | null>(null);
  const buscaFinal = useDebounce(busca, 350);

  // Trocar de tabela zera a navegação.
  useEffect(() => {
    setPagina(1);
    setBusca('');
    setOrdem(null);
    setAberta(null);
  }, [config.tabela]);

  const colunasQ = useBackendTableColumns(config);
  const colunas = colunasQ.data;
  const ordemEfetiva = useMemo(
    () => ordem ?? escolherOrdenacao(config, colunas ?? []),
    [ordem, config, colunas],
  );

  const linhasQ = useBackendTableRows(config, colunas, {
    pagina,
    porPagina: POR_PAGINA,
    busca: buscaFinal,
    ordenarPor: ordemEfetiva.coluna,
    decrescente: ordemEfetiva.decrescente,
  });

  const visiveis = (colunas ?? []).slice(0, COLUNAS_NA_GRADE);
  const total = linhasQ.data?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const linhas = linhasQ.data?.linhas ?? [];
  const erro = colunasQ.error ?? linhasQ.error;

  function alternarOrdem(coluna: string) {
    setPagina(1);
    setOrdem((atual) => {
      const base = atual ?? ordemEfetiva;
      return base.coluna === coluna
        ? { coluna, decrescente: !base.decrescente }
        : { coluna, decrescente: false };
    });
  }

  function exportar() {
    const nomes = (colunas ?? []).map((c) => c.nome);
    const blob = new Blob([linhasParaCsv(nomes, linhas)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.tabela}-pagina-${pagina}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card data-testid="backend-table-view">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-lg">{config.titulo}</CardTitle>
            <CardDescription>{config.descricao}</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs">
            {config.tabela}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setPagina(1);
              }}
              placeholder="Buscar nos campos de texto…"
              className="pl-8"
              aria-label="Buscar registros"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={exportar}
            disabled={linhas.length === 0}
            data-testid="backend-export"
          >
            <Download className="mr-1 h-4 w-4" /> Exportar página (CSV)
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {erro ? (
          <Alert variant="destructive" data-testid="backend-error">
            <AlertTitle>Não foi possível ler esta tabela</AlertTitle>
            <AlertDescription>{erro.message}</AlertDescription>
          </Alert>
        ) : colunasQ.isLoading || linhasQ.isLoading ? (
          <div className="space-y-2" data-testid="backend-loading">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : !colunas || colunas.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground" data-testid="backend-empty">
            Nenhum registro visível para o seu papel nesta tabela.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {visiveis.map((c) => (
                      <TableHead key={c.nome}>
                        <button
                          type="button"
                          className="flex items-center gap-1 font-medium"
                          onClick={() => alternarOrdem(c.nome)}
                        >
                          {c.nome}
                          {ordemEfetiva.coluna === c.nome &&
                            (ordemEfetiva.decrescente ? (
                              <ArrowDown className="h-3 w-3" />
                            ) : (
                              <ArrowUp className="h-3 w-3" />
                            ))}
                        </button>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={visiveis.length} className="py-6 text-center text-sm">
                        Nenhum registro encontrado para a busca.
                      </TableCell>
                    </TableRow>
                  ) : (
                    linhas.map((linha, i) => (
                      <TableRow
                        key={i}
                        className="cursor-pointer"
                        onClick={() => setAberta(linha)}
                        data-testid="backend-row"
                      >
                        {visiveis.map((c) => (
                          <TableCell key={c.nome} className="max-w-[260px] truncate">
                            {formatarCelula(linha[c.nome])}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            {colunas.length > COLUNAS_NA_GRADE && (
              <p className="text-xs text-muted-foreground">
                Mostrando {COLUNAS_NA_GRADE} de {colunas.length} colunas. Clique na linha para ver
                todos os campos.
              </p>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground" data-testid="backend-total">
                {total.toLocaleString('pt-BR')} registro(s) · página {pagina} de {totalPaginas}
              </span>
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Página anterior"
                  disabled={pagina <= 1}
                  onClick={() => setPagina((p) => p - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Próxima página"
                  disabled={pagina >= totalPaginas}
                  onClick={() => setPagina((p) => p + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
      <BackendRowSheet
        titulo={config.titulo}
        colunas={colunas ?? []}
        linha={aberta}
        onClose={() => setAberta(null)}
      />
    </Card>
  );
}
